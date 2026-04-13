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

describe('RBAC Middleware', () => {
  describe('Upload endpoint role check', () => {
    it('should reject viewer from uploading', async () => {
      const viewerUser = {
        _id: 'viewer123',
        role: 'viewer',
        name: 'Viewer',
        email: 'viewer@test.com',
      };
      User.findById = jest.fn().mockResolvedValue(viewerUser);

      const token = createToken('viewer123');
      const res = await request(app)
        .post('/api/videos/upload')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
    });

    it('should allow editor to access upload endpoint', async () => {
      const editorUser = {
        _id: 'editor123',
        role: 'editor',
        name: 'Editor',
        email: 'editor@test.com',
      };
      User.findById = jest.fn().mockResolvedValue(editorUser);

      const token = createToken('editor123');
      const res = await request(app)
        .post('/api/videos/upload')
        .set('Authorization', `Bearer ${token}`);

      // 400 because no file, but NOT 403
      expect(res.status).toBe(400);
    });
  });

  describe('Admin endpoint protection', () => {
    it('should reject non-admin from admin routes', async () => {
      const editorUser = {
        _id: 'editor123',
        role: 'editor',
        name: 'Editor',
        email: 'editor@test.com',
      };
      User.findById = jest.fn().mockResolvedValue(editorUser);

      const token = createToken('editor123');
      const res = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
    });

    it('should allow admin to access admin routes', async () => {
      const adminUser = {
        _id: 'admin123',
        role: 'admin',
        name: 'Admin',
        email: 'admin@test.com',
      };
      User.findById = jest.fn().mockResolvedValue(adminUser);

      const mockUsers = [];
      const User2 = require('../src/models/User');
      User2.countDocuments = jest.fn().mockResolvedValue(0);
      User2.find = jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue(mockUsers),
          }),
        }),
      });

      const token = createToken('admin123');
      const res = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
    });
  });
});
