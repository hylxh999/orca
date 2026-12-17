import { z } from 'zod'

// This page has a hash-only script policy. Disable schema JIT before any schema is created.
z.config({ jitless: true })
