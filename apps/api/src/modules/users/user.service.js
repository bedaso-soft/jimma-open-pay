import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import User, { serializeUser } from './user.model.js';

export const createUserRepository = () => ({
  async findById(id, { includePassword = false } = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    const query = User.findById(id);
    if (includePassword) {
      query.select('+passwordHash');
    }
    return query.lean();
  },

  async findByEmail(email, { includePassword = false } = {}) {
    const query = User.findOne({ email: email.toLowerCase().trim() });
    if (includePassword) {
      query.select('+passwordHash');
    }
    return query.lean();
  },

  async findByPhone(phone) {
    if (!phone) {
      return null;
    }
    return User.findOne({ phone: phone.trim() }).lean();
  },

  async create(data) {
    const user = await User.create(data);
    return user.toObject();
  },

  async updateById(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return null;
    }
    return User.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).lean();
  },

  async findManyByIds(ids) {
    const validIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return [];
    }
    return User.find({ _id: { $in: validIds } }).lean();
  },

  async deleteById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return;
    }
    await User.findByIdAndDelete(id);
  },
});

export const createUserService = ({ userRepository = createUserRepository() } = {}) => {
  const getActiveUserById = async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user || user.status !== 'active') {
      return null;
    }
    return serializeUser(user);
  };

  const getProfile = async (userId) => {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw ApiError.notFound('User not found');
    }
    return serializeUser(user);
  };

  const updateProfile = async (userId, updates) => {
    if (updates.phone) {
      const existingByPhone = await userRepository.findByPhone(updates.phone);
      if (existingByPhone && String(existingByPhone._id) !== String(userId)) {
        throw ApiError.conflict('Phone number is already registered');
      }
    }

    const updated = await userRepository.updateById(userId, updates);
    if (!updated) {
      throw ApiError.notFound('User not found');
    }

    return serializeUser(updated);
  };

  return {
    getActiveUserById,
    getProfile,
    updateProfile,
  };
};
