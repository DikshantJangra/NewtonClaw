import { Context } from 'telegraf';
import { IUser } from '../config/store.js';

export { IUser };

export interface MyContext extends Context {
  user?: IUser;
}
