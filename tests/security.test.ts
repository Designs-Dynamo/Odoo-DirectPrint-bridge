import { restrictToLocalhost } from '../src/middleware/security';

describe('Localhost Security Middleware', () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockReq = {
      socket: {
        remoteAddress: '127.0.0.1'
      }
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    mockNext = jest.fn();
  });

  it('should call next() for local IPv4 127.0.0.1 requests', () => {
    mockReq.socket.remoteAddress = '127.0.0.1';
    restrictToLocalhost(mockReq, mockRes, mockNext);
    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.status).not.toHaveBeenCalled();
  });

  it('should call next() for local IPv6 ::1 requests', () => {
    mockReq.socket.remoteAddress = '::1';
    restrictToLocalhost(mockReq, mockRes, mockNext);
    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.status).not.toHaveBeenCalled();
  });

  it('should reject remote IP addresses with 403 status', () => {
    mockReq.socket.remoteAddress = '192.168.1.50';
    restrictToLocalhost(mockReq, mockRes, mockNext);
    expect(mockNext).not.toHaveBeenCalled();
    expect(mockRes.status).toHaveBeenCalledWith(403);
    expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
      error: 'Forbidden'
    }));
  });
});
