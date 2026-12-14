import pino, { type LoggerOptions } from 'pino';
import { config } from '../config/config';

//pre check the env for application
const isProd = config.env === 'production';

//base config for the pino
const baseConfig: LoggerOptions = {
  level: process.env.LOG_LEVEL || (isProd ? 'info' : 'debug'),
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'password', 'token'],
    censor: '[REDACTED]',
  },
};

//dev config for the pino
const devConfig: LoggerOptions = {
  ...baseConfig,
  transport: {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'SYS:HH:MM:ss',
      ignore: 'pid,hostname',
    },
  },
};

const prodConfig: LoggerOptions = {
  ...baseConfig,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: {
    level: (label) => ({ level: label }),
  },
};

export const logger = pino(isProd ? prodConfig : devConfig);
