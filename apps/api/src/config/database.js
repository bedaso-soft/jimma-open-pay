import mongoose from 'mongoose';
import logger from '../utils/logger.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

const registerConnectionListeners = () => {
  if (listenersRegistered) {
    return;
  }
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connection established', {
      host: mongoose.connection.host,
      database: mongoose.connection.name,
    });
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB connection disconnected');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB connection reconnected', {
      host: mongoose.connection.host,
      database: mongoose.connection.name,
    });
  });

  mongoose.connection.on('error', (error) => {
    logger.error('MongoDB connection error', { error });
  });
};

export const isDatabaseReady = () => mongoose.connection.readyState === 1;

export const getDatabaseStatus = () =>
  READY_STATE_LABELS[mongoose.connection.readyState] || 'unknown';

export const connectDB = async (uri = process.env.MONGODB_URI) => {
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB');
  }

  registerConnectionListeners();

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
  });

  return connection;
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState === 0) {
    return;
  }

  await mongoose.disconnect();
};

export default connectDB;
