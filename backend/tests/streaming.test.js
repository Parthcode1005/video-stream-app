const request = require('supertest');
const app = require('../src/app');

jest.mock('../src/models/User');
jest.mock('../src/models/Video');
jest.mock('../src/models/Settings');

describe('Streaming Endpoint', () => {
  it('should reject unauthenticated stream requests', async () => {
    const res = await request(app).get('/api/videos/someid/stream');
    expect(res.status).toBe(401);
  });
});

describe('Health Check', () => {
  it('should return health status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
