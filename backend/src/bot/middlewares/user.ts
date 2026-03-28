import { MiddlewareFn } from 'telegraf';
import { MyContext, IUser } from '../types.js';
import UserModel from '../../models/User.js';

export const userMiddleware: MiddlewareFn<MyContext> = async (ctx, next) => {
  if (ctx.from) {
    const telegramId = ctx.from.id.toString();
    const user = await UserModel.findOne({ telegramId }) as IUser | null;
    if (user) {
      ctx.user = user;
    }
  }
  return next();
};
