import { MiddlewareFn } from 'telegraf';
import { MyContext } from '../types.js';
import { getLocalUser, updateLocalUser } from '../../config/store.js';

export const userMiddleware: MiddlewareFn<MyContext> = async (ctx, next) => {
  if (ctx.from) {
    const telegramId = ctx.from.id.toString();
    let user = getLocalUser();

    // Update the ID if it's missing, empty, or PENDING
    if (!user.telegramId || user.telegramId === '' || user.telegramId === 'PENDING') {
      user = updateLocalUser({
        telegramId,
        firstName: user.firstName || ctx.from.first_name
      });
    }

    // Always fetch latest state
    ctx.user = user;
  }
  return next();
};
