import { serve } from 'inngest/next';
import { inngest } from '@/inngest/client';
import { nightlyRefresh } from '@/inngest/functions/nightly-refresh';

export const { GET, POST, PUT } = serve({
  client: inngest,
  functions: [nightlyRefresh],
});
