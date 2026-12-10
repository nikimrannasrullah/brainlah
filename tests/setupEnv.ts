import path from 'node:path';

process.env.DATABASE_URL = `file:${path.resolve(__dirname, '../.test-data/test.db')}`;
process.env.ADMIN_SESSION_SECRET = 'test-secret-test-secret-test-secret';
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'test-password-123';
process.env.LOG_LEVEL = 'error';
process.env.PUBLIC_URL = 'http://quiz.example.test';
