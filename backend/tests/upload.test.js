const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const config = require('../src/config/env');
const User = require('../src/models/User');

jest.mock('../src/models/User');
jest.mock('../src/models/Video');
jest.mock('../src/models/Settings');

const createToken = (userId) => {
  return jwt.sign({ id: userId }, config.jwtSecret, { expiresIn: '1h' });
};

describe('Upload Endpoint', () => {
  it('should reject upload without authentication', async () => {
    const res = await request(app).post('/api/videos/upload');
    expect(res.status).toBe(401);
  });

  it('should reject upload without file', async () => {
    const editorUser = {
      _id: 'editor1',
      role: 'editor',
      name: 'Editor',
      email: 'e@test.com',
      organisation: '',
    };
    User.findById = jest.fn().mockResolvedValue(editorUser);

    const token = createToken('editor1');
    const res = await request(app)
      .post('/api/videos/upload')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/no video/i);
  });

  it('should reject non-video file types', async () => {
    const editorUser = {
      _id: 'editor1',
      role: 'editor',
      name: 'Editor',
      email: 'e@test.com',
      organisation: '',
    };
    User.findById = jest.fn().mockResolvedValue(editorUser);

    const token = createToken('editor1');
    const res = await request(app)
      .post('/api/videos/upload')
      .set('Authorization', `Bearer ${token}`)
      .attach('video', Buffer.from('fake text content'), {
        filename: 'test.txt',
        contentType: 'text/plain',
      });

    expect(res.status).toBe(500); // Multer throws error for invalid type
  });
});
