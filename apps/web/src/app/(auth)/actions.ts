// The server actions became endpoints under src/api/actions/: these keep
// their names and signatures for the pages that call them.
import { callAction } from '@/lib/call-action';

export type LoginActionState = {
  status: 'idle' | 'in_progress' | 'success' | 'failed' | 'invalid_data';
};

export const login = (_: LoginActionState, formData: FormData): Promise<LoginActionState> =>
  callAction<LoginActionState>('login', formData);

export type RegisterActionState = {
  status: 'idle' | 'in_progress' | 'success' | 'failed' | 'user_exists' | 'invalid_data';
};

export const register = (_: RegisterActionState, formData: FormData): Promise<RegisterActionState> =>
  callAction<RegisterActionState>('register', formData);
