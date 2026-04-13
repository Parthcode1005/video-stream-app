const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const config = require('../src/config/env');
const User = require('../src/models/User');
const Video = require('../src/models/Video');

jest.mock('../src/models/User');
jest.mock('../src/models/Video');
jest.mock('../src/models/Settings');

const createToken = (userId) => jwt.sign({ id: userId }, config.jwtSecret, { expiresIn: '1h' });

describe('PATCH /api/videos/:id/review', () => {
  let flaggedVideo;

  beforeEach(() => {
    flaggedVideo = {
      _id: 'vid1',
      uploadedBy: { toString: () => 'editor1', _id: 'editor1' },
      sensitivity: { classification: 'flagged', score: 0.9, details: [] },
      review: { state: 'pending_review' },
      filename: 'a.mp4',
      thumbnail: '',
      variants: [],
      save: jest.fn().mockResolvedValue(true),
    };
  });

  it('should reject viewer', async () => {
    User.findById = jest.fn().mockResolvedValue({
      _id: 'viewer1',
      role: 'viewer',
      name: 'V',
      email: 'v@test.com',
    });
    const token = createToken('viewer1');
    const res = await request(app)
      .patch('/api/videos/vid1/review')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'approve' });
    expect(res.status).toBe(403);
  });

  it('should allow editor to approve own flagged video', async () => {
    User.findById = jest.fn().mockResolvedValue({
      _id: 'editor1',
      role: 'editor',
      name: 'E',
      email: 'e@test.com',
    });
    Video.findById = jest.fn().mockResolvedValue(flaggedVideo);
    const token = createToken('editor1');
    const res = await request(app)
      .patch('/api/videos/vid1/review')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'approve' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(flaggedVideo.save).toHaveBeenCalled();
  });
});

describe('POST /api/videos/:id/stream-token', () => {
  it('should require authentication', async () => {
    const res = await request(app).post('/api/videos/vid1/stream-token');
    expect(res.status).toBe(401);
  });

  it('should return stream URL for owner when ready', async () => {
    User.findById = jest.fn().mockResolvedValue({
      _id: 'editor1',
      role: 'editor',
      name: 'E',
      email: 'e@test.com',
    });
    Video.findById = jest.fn().mockResolvedValue({
      _id: 'vid1',
      uploadedBy: { toString: () => 'editor1', _id: 'editor1' },
      streamReady: true,
    });
    const token = createToken('editor1');
    const res = await request(app).post('/api/videos/vid1/stream-token').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.url).toContain('/api/videos/vid1/stream');
    expect(res.body.url).toContain('st=');
  });
});
