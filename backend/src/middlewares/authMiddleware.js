const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { User } = require('../models');

const authMiddleware = async (req, res, next) => {
  try {
    // Get token from header or query string (for window.open)
    const token = req.header('Authorization')?.replace('Bearer ', '') || req.query.token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No authentication token provided',
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const decodedId = decoded?.id;

    if (!decodedId || !mongoose.Types.ObjectId.isValid(decodedId)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token payload',
      });
    }

    let user = null;

    // Find user in the appropriate table based on role in token
    if (decoded.role === 'STUDENT') {
      const { Student } = require('../models');
      user = await Student.findById(decoded.id).select('-password');
    } else if (decoded.role === 'AGENT') {
      const { Agent } = require('../models');
      user = await Agent.findById(decoded.id).select('-password');
    } else if (decoded.role === 'AGENT_STAFF') {
      const { AgentStaff } = require('../models');
      // Added deletedAt clause in model check below
      user = await AgentStaff.findById(decoded.id).select('-password');
    } else if (decoded.role === 'COUNSELLOR') {
      const { Counsellor } = require('../models');
      user = await Counsellor.findById(decoded.id).select('-password');
    } else if (decoded.role === 'ADMIN' || decoded.role === 'SUPER_ADMIN') {
      user = await User.findById(decoded.id).select('-password');
    } else {
      return res.status(401).json({
        success: false,
        message: 'Invalid user role',
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User not found',
      });
    }

    if (user.deletedAt || user.isDeleted) {
      return res.status(403).json({
        success: false,
        message: 'Account has been deleted',
        reason: 'ACCOUNT_DELETED',
        role: decoded.role
      });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Account is inactive',
        reason: 'ACCOUNT_INACTIVE',
        role: decoded.role
      });
    }

    // Check login permission for Agents
    if (decoded.role === 'AGENT' && user.canLogin === false) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Your login permission has been revoked.',
        reason: 'PERMISSION_REVOKED',
        role: 'AGENT'
      });
    }

    // Check parent agent status for AGENT_STAFF
    if (decoded.role === 'AGENT_STAFF') {
      const { Agent } = require('../models');
      const parentAgent = await Agent.findById(user.agent_id);
      if (!parentAgent || parentAgent.status !== 'active') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. The associated Agent account is inactive.',
          reason: 'PARENT_AGENT_INACTIVE',
          role: 'AGENT_STAFF'
        });
      }
      user.accessibleCountries = parentAgent.accessibleCountries;
      user.accessibleUniversities = parentAgent.accessibleUniversities;
    }

    // Attach user to request
    req.user = user;
    req.userId = user._id;
    req.userRole = decoded.role; // Use role from token

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token',
      });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired',
      });
    }
    if (error.name === 'CastError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token payload',
      });
    }
    return res.status(500).json({
      success: false,
      message: 'Authentication failed',
      error: error.message,
    });
  }
};

module.exports = authMiddleware;
