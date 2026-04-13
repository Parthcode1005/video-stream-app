const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const config = require('../src/config/env');
const User = require('../src/models/User');
const Video = require('../src/models/Video');

jest.mock('../src/models/User');
jest.mock('../src/models/Video');

const createToken = (userId) => jwt.sign({ id: userId }, config.jwtSecret, { expiresIn: '1h' });

describe('GET /api/videos/stats', () => {
  it('returns 401 without auth', async () => {
    const res = await request(app).get('/api/videos/stats');
    expect(res.status).toBe(401);
  });

  it('scopes stats to uploadedBy for non-admin', async () => {
    const editor = { _id: 'e1', role: 'editor', name: 'E', email: 'e@test.com' };
    User.findById = jest.fn().mockResolvedValue(editor);
    Video.aggregate = jest.fn().mockResolvedValue([
      { _id: null, total: 5, processing: 1, safe: 3, flagged: 1, pending: 0 },
    ]);

    const res = await request(app)
      .get('/api/videos/stats')
      .set('Authorization', `Bearer ${createToken('e1')}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.stats).toEqual({
      total: 5,
      processing: 1,
      safe: 3,
      flagged: 1,
      pending: 0,
    });
    const pipeline = Video.aggregate.mock.calls[0][0];
    expect(pipeline[0].$match).toEqual({ uploadedBy: editor._id });
  });

  it('admin match has no uploadedBy filter', async () => {
    const admin = { _id: 'a1', role: 'admin', name: 'A', email: 'a@test.com' };
    User.findById = jest.fn().mockResolvedValue(admin);
    Video.aggregate = jest.fn().mockResolvedValue([]);

    const res = await request(app)
      .get('/api/videos/stats')
      .set('Authorization', `Bearer ${createToken('a1')}`);

    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({
      total: 0,
      processing: 0,
      safe: 0,
      flagged: 0,
      pending: 0,
    });
    const pipeline = Video.aggregate.mock.calls[0][0];
    expect(pipeline[0].$match).toEqual({});
  });
});
