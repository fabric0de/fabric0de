import { scheduler, type Env } from './refresh.js';
import { serve } from './snapshot.js';

const refresh = scheduler();
export default {
  fetch(req: Request, { MUSIC }: Pick<Env, 'MUSIC'>) {
    return serve(req, { get: (key, type) => MUSIC.get(key, type) });
  },
  async scheduled(_event: unknown, env: Env) {
    await refresh(env);
  },
};
