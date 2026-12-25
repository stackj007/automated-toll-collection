import express from 'express'
import session from 'express-session'
import cors from 'cors'
import bodyParser from 'body-parser'
import passport from './_src/passport'
import {AppDataSource} from './_src/data-source'
import 'dotenv/config'
import fileUpload from 'express-fileupload'
import {TypeormStore} from 'connect-typeorm'
import {Session} from './_src/entity/Session'
import router from "./router";

const sessionRepository = AppDataSource.getRepository(Session)
const app = express()

const sessionSecret = process.env.SESSION_SECRET
if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error('SESSION_SECRET must be set and contain at least 32 characters')
}

const sessionMiddleware = session({
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {maxAge: 1000 * 60 * 60 * 24 * 365},
  store: new TypeormStore({
    cleanupLimit: 2,
    limitSubquery: false,
    ttl: 86400,
  }).connect(sessionRepository),
})

app.set('json replacer', (key:string, value:unknown) => key === 'password' ? undefined : value)
app.use('/api/stripe-webhook', express.raw({type: 'application/json'}))
app.use(express.json())
app.use(bodyParser.urlencoded({limit: '50mb', extended: true}))
app.use(sessionMiddleware)

app.use(passport.initialize())
app.use(passport.session())
app.use(bodyParser.raw({type: 'application/json'}))
app.use(bodyParser.json({limit: '50mb'}))
app.use(cors({
  origin: process.env.FRONTEND_URL,
  credentials: true,
  allowedHeaders: 'Content-Type, Authorization',
  methods: "GET,HEAD,PUT,PATCH,POST,DELETE"
}))
app.use(fileUpload({limits: {fileSize: 50 * 1024 * 1024},}))

app.get(['/health', '/api/health'], async (_req, res) => {
  try {
    await AppDataSource.query("SELECT 1")
    res.json({api:"ok",database:"ok"})
  } catch {
    res.status(503).json({database:"unavailable"})
  }
})

app.use('/api', (req, res, next) => {
  if (!['/login','/register','/user', '/stripe-webhook'].includes(req.path) && !req.user){
    return res.status(401).json({error:'Sign in first'})
  }
  next()
})

app.use('/api', router)
app.use('/api', (_req,res) => res.sendStatus(404))
app.use(express.static('public'))
app.get('*', (_req,res) => res.sendFile('index.html', {root:'public'}));

(async () => {
  await AppDataSource.initialize()
  console.log('Database is connected')
  app.listen(process.env.PORT || 8000)

  module.exports = app
})()
