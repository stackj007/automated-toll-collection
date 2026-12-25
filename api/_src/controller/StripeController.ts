import {AppDataSource} from "../data-source";
import {Transaction} from "../entity/Transaction";
import {User} from "../entity/User";
import type {Stripe} from "stripe";
import stripe from "../stripe";
import {Request, Response} from "express";

export class StripeController {
  public async handleStripeWebhook(req: Request, res: Response) {
    const handleTransaction = async (status: 'completed' | 'failed', stripeSessionId: string)=>  {

      await AppDataSource.transaction(async (manager) => {
        const transaction = await manager.findOne(Transaction,{
          where: {stripeSessionId},
          relations: ['user'],
          lock: {mode: 'pessimistic_write'}
        })


        if (!transaction) {
          throw new Error('Transaction not found')
        }

        if (transaction.status === 'completed') {
          return
        }

        if (transaction.type === 'deposit' && !transaction.user) {
          throw new Error('Deposit transaction has no user')
        }

        transaction.status = status
        await manager.save(Transaction, transaction)

        if (status === 'completed' && transaction.type === 'deposit' && transaction.user) {
          transaction.user.balance = String(Number(transaction.user.balance) + Number(transaction.amount))
          await manager.save(User, transaction.user)
        }
      })
    }

        const signature = req.get('stripe-signature')
        const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

        if (!webhookSecret) {
          return res.status(500).send('Webhook configuration missing')
        }

        if (!signature) {
          return res.status(400).send('Missing Stripe signature')
        }

        let event: Stripe.Event

        try {
          event = stripe.webhooks.constructEvent(
            req.body,
            signature,
            webhookSecret
          )
        } catch {
          return res.status(400).send('Invalid webhook signature')
        }

        if (event.livemode) {
          return res.status(400).send('Live payments are not supported')
        }

    try {
      switch (event.type) {
        case 'checkout.session.async_payment_failed':
          const checkoutSessionAsyncPaymentFailed = event.data.object
          await handleTransaction('failed', checkoutSessionAsyncPaymentFailed.id)
          break
        case 'checkout.session.completed':
        case 'checkout.session.async_payment_succeeded': {
          const session = event.data.object

          if (session.payment_status !== 'paid') {
            break
          }

          if (session.currency !== 'egp') {
            throw new Error('Unexpected payment currency')
          }

          await handleTransaction('completed', session.id)
          break
        }
        case 'checkout.session.expired':
          const checkoutSessionExpired = event.data.object
          await handleTransaction('failed', checkoutSessionExpired.id)
          break
        default:
          console.log(`Unhandled event type ${event.type}`)
      }

      res.send()
    } catch (e) {
      console.log('Error handling webhook', e)
      res.status(400).json({message: 'Error handling webhook'})
    }
  }
}
