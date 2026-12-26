// Complete OpenAPI 3.0.3 Specification for Workverse Backend API

function getOpenApiSpec(port = 5000) {
  return {
    openapi: '3.0.3',
    info: {
      title: 'Workverse Production Backend API',
      version: '2.0.0',
      description:
        'Full-stack REST API powered by Express.js and SQLite WAL persistence for Freelancer & Client Workspaces, Escrow Payments, Time Tracking, Kanban Delivery, Messaging, and Authentication.',
    },
    servers: [
      { url: `http://localhost:${port}`, description: 'Localhost Server' },
      { url: `http://127.0.0.1:${port}`, description: 'Loopback Server' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    tags: [
      { name: 'System', description: 'Health checks, live database metrics, and global search' },
      { name: 'Auth & Settings', description: 'JWT authentication, registration, and workspace preferences' },
      { name: 'Talents & Projects', description: 'Verified talent directory and client project postings' },
      { name: 'Kanban & Delivery', description: 'Interactive sprint milestone columns and cards' },
      { name: 'Contracts & Proposals', description: 'Client hiring offers and contractor bid submissions' },
      { name: 'Time & Wallet', description: 'Stopwatch session logging, wallet balance, and withdrawals' },
      { name: 'Messages, Files & Escrow', description: 'Real-time collaboration threads, deliverables, team, and escrow payouts' },
      { name: 'Platform Catalog', description: 'Pricing plans, resources hub, bookmarks, and newsletter' },
      { name: 'Notifications', description: 'Real-time role-aware workspace notifications and read status controls' },
      { name: 'Productivity Suite', description: 'Role-scoped deadlines, reminders, work sessions, project budgets, feedback, and proposal drafting' },
      { name: 'Audit & Compliance', description: 'Enterprise compliance audit logs and financial CSV exports' },
    ],
    paths: {
      '/api/health': {
        get: { tags: ['System'], summary: 'Health & SQLite connection check', responses: { 200: { description: 'OK' } } },
      },
      '/api/system/metrics': {
        get: {
          tags: ['System'],
          summary: 'Real-time server uptime, memory telemetry, and SQLite database health',
          responses: {
            200: {
              description: 'System telemetry metrics',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      status: { type: 'string', example: 'ok' },
                      uptime: {
                        type: 'object',
                        properties: {
                          seconds: { type: 'integer', example: 1240 },
                          formatted: { type: 'string', example: '0h 20m 40s' },
                        },
                      },
                      memory: {
                        type: 'object',
                        properties: {
                          rssMB: { type: 'number', example: 64.2 },
                          heapTotalMB: { type: 'number', example: 42.1 },
                          heapUsedMB: { type: 'number', example: 28.5 },
                        },
                      },
                      database: {
                        type: 'object',
                        properties: {
                          engine: { type: 'string', example: 'SQLite 3 (Built-in WAL Mode)' },
                          healthy: { type: 'boolean', example: true },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/stats': {
        get: { tags: ['System'], summary: 'Live registered-user and workspace metrics from SQLite', responses: { 200: { description: 'OK' } } },
      },
      '/api/search': {
        get: {
          tags: ['System'],
          summary: 'Unified search across talents, projects, and resources',
          parameters: [{ name: 'q', in: 'query', schema: { type: 'string', default: 'react' }, description: 'Search query keyword' }],
          responses: { 200: { description: 'Search results' } },
        },
      },
      '/api/auth/login': {
        post: {
          tags: ['Auth & Settings'],
          summary: 'Authenticate user and issue 30-day JWT token',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { email: 'arjun@workverse.io', password: 'password123', role: 'freelancer' },
              },
            },
          },
          responses: {
            200: { description: 'JWT Token + User Object' },
            401: { description: 'Invalid credentials' },
            429: { description: 'Too many authentication attempts (Rate limit: 60 req/min)' },
          },
        },
      },
      '/api/auth/register': {
        post: {
          tags: ['Auth & Settings'],
          summary: 'Create a new client or freelancer account',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { name: 'Riya Kapoor', email: 'riya@studio.io', password: 'password123', role: 'freelancer' },
              },
            },
          },
          responses: {
            201: { description: 'Created' },
            409: { description: 'Email already registered' },
            429: { description: 'Too many registration attempts (Rate limit: 60 req/min)' },
          },
        },
      },
      '/api/auth/me': {
        get: {
          tags: ['Auth & Settings'],
          summary: 'Get authenticated current user profile',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'Current user' }, 401: { description: 'Unauthorized' } },
        },
      },
      '/api/auth/profile': {
        patch: {
          tags: ['Auth & Settings'],
          summary: 'Update the authenticated user and linked freelancer profile',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { name: 'Riya Kapoor', title: 'Product Engineer', hourlyRate: 65, skills: ['React', 'Node.js'] },
              },
            },
          },
          responses: { 200: { description: 'Profile updated' }, 400: { description: 'Invalid profile fields' } },
        },
      },
      '/api/auth/forgot-password': {
        post: {
          tags: ['Auth & Settings'],
          summary: 'Queue password reset verification for account email',
          requestBody: {
            required: true,
            content: { 'application/json': { example: { email: 'arjun@workverse.io' } } },
          },
          responses: { 200: { description: 'Reset queued' } },
        },
      },
      '/api/settings': {
        get: { tags: ['Auth & Settings'], summary: 'Fetch workspace settings', responses: { 200: { description: 'Settings object' } } },
        put: {
          tags: ['Auth & Settings'],
          summary: 'Update workspace & notification settings',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { workspaceName: 'Workverse Ventures', billingEmail: 'finance@workverse.io', autoEscrowRelease: true, twoFactorAuth: true, emailDigest: 'Daily' },
              },
            },
          },
          responses: { 200: { description: 'Updated' } },
        },
      },
      '/api/talents': {
        get: {
          tags: ['Talents & Projects'],
          summary: 'Filter and sort registered freelancers, optionally paginated',
          parameters: [
            { name: 'search', in: 'query', description: 'Case-insensitive search across freelancer names, titles, and skills', schema: { type: 'string', maxLength: 100, default: '' } },
            { name: 'category', in: 'query', schema: { type: 'string', maxLength: 100, default: '' } },
            { name: 'experience', in: 'query', schema: { type: 'string', maxLength: 100, default: '' } },
            { name: 'rateRange', in: 'query', description: '< $35 means below 35; $35 - $50 includes both endpoints; > $50 means above 50', schema: { type: 'string', enum: ['All', '< $35', '$35 - $50', '> $50'], default: 'All' } },
            { name: 'location', in: 'query', description: 'United States matches locations containing United States; Europe matches UK or Germany; Global (Remote) matches Remote', schema: { type: 'string', enum: ['All', 'United States', 'Europe', 'Global (Remote)'], default: 'All' } },
            { name: 'availableOnly', in: 'query', schema: { type: 'string', enum: ['true', 'false'], default: 'false' } },
            { name: 'verifiedOnly', in: 'query', schema: { type: 'string', enum: ['true', 'false'], default: 'false' } },
            { name: 'topRatedOnly', in: 'query', description: 'Only talents rated 4.9 or higher', schema: { type: 'string', enum: ['true', 'false'], default: 'false' } },
            { name: 'sortBy', in: 'query', description: 'Top Rated: rating DESC, reviews_count DESC, created_at DESC; Most Reviews: reviews_count DESC, rating DESC, created_at DESC; Rate: Low to High: hourly_rate ASC, rating DESC; Rate: High to Low: hourly_rate DESC, rating DESC', schema: { type: 'string', enum: ['Top Rated', 'Most Reviews', 'Rate: Low to High', 'Rate: High to Low'], default: 'Top Rated' } },
            { name: 'paginate', in: 'query', description: 'Set true for a paginated object; omitted or false preserves the legacy array response', schema: { type: 'string', enum: ['true', 'false'], default: 'false' } },
            { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
            { name: 'limit', in: 'query', description: 'Maximum records per page (1 to 100)', schema: { type: 'integer', minimum: 1, maximum: 100, default: 6 } },
          ],
          responses: {
            200: {
              description: 'Legacy array unless paginate=true; paginated responses include page data and global metadata',
              content: {
                'application/json': {
                  schema: {
                    oneOf: [
                      { type: 'array', items: { type: 'object', description: 'Formatted talent record' } },
                      {
                        type: 'object',
                        required: ['talents', 'pagination', 'stats', 'categoryCounts'],
                        properties: {
                          talents: { type: 'array', items: { type: 'object', description: 'Formatted talent record' } },
                          pagination: {
                            type: 'object',
                            required: ['page', 'limit', 'total', 'totalPages', 'hasNext', 'hasPrev'],
                            properties: {
                              page: { type: 'integer', example: 1 },
                              limit: { type: 'integer', example: 6 },
                              total: { type: 'integer', example: 18 },
                              totalPages: { type: 'integer', example: 3 },
                              hasNext: { type: 'boolean', example: true },
                              hasPrev: { type: 'boolean', example: false },
                            },
                          },
                          stats: {
                            type: 'object',
                            properties: {
                              registeredTalentCount: { type: 'integer', example: 18 },
                              verifiedTalentCount: { type: 'integer', example: 15 },
                              totalVerifiedReviews: { type: 'integer', example: 1240 },
                              averageTalentRating: { type: 'number', example: 4.8 },
                              skillSpecializationCount: { type: 'integer', example: 42 },
                            },
                          },
                          categoryCounts: {
                            type: 'object',
                            properties: {
                              'All Categories': { type: 'integer', example: 18 },
                              Development: { type: 'integer', example: 8 },
                              'Design & Creative': { type: 'integer', example: 4 },
                              'Data & Analytics': { type: 'integer', example: 3 },
                              Marketing: { type: 'integer', example: 3 },
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
            400: { description: 'Invalid, duplicate, or unsupported talent filter' },
          },
        },
      },
      '/api/talents/{id}': {
        get: {
          tags: ['Talents & Projects'],
          summary: 'Get a single verified freelancer profile by ID',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', default: 'arjun-mehta' } }],
          responses: { 200: { description: 'Talent profile' }, 404: { description: 'Not found' } },
        },
      },
      '/api/projects': {
        get: {
          tags: ['Talents & Projects'],
          summary: 'List all live projects',
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string', default: 'All' } },
            { name: 'search', in: 'query', schema: { type: 'string', default: '' } },
          ],
          responses: { 200: { description: 'Projects array' } },
        },
        post: {
          tags: ['Talents & Projects'],
          summary: 'Create a new project brief',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { title: 'Realtime Telemetry API', category: 'Web Development', description: 'High-throughput WebSocket analytics service.', budget: '$2,400', deadline: 'Dec 22, 2026' },
              },
            },
          },
          responses: { 201: { description: 'Created project' } },
        },
      },
      '/api/kanban': {
        get: { tags: ['Kanban & Delivery'], summary: 'List all sprint kanban task cards', responses: { 200: { description: 'Kanban tasks' } } },
        post: {
          tags: ['Kanban & Delivery'],
          summary: 'Create a new Kanban task card',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { title: 'Implement WebSocket Sync', project: 'SaaS Dashboard Development', column: 'backlog', priority: 'High', estimate: '6 hrs' },
              },
            },
          },
          responses: { 201: { description: 'Created task' } },
        },
      },
      '/api/kanban/{id}/column': {
        patch: {
          tags: ['Kanban & Delivery'],
          summary: 'Move a Kanban card between sprint stages',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', default: 'kb-1' } }],
          requestBody: {
            required: true,
            content: { 'application/json': { example: { column: 'progress' } } },
          },
          responses: { 200: { description: 'Updated task' } },
        },
      },
      '/api/contracts': {
        get: { tags: ['Contracts & Proposals'], summary: 'List active & completed contracts', responses: { 200: { description: 'Contracts array' } } },
        post: {
          tags: ['Contracts & Proposals'],
          summary: 'Hire talent & fund initial escrow contract',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { title: 'Design System Sprint', freelancerId: 'usr-freelancer-1', freelancerName: 'Arjun Mehta', budget: '1800', type: 'Fixed Price' },
              },
            },
          },
          responses: { 201: { description: 'Contract created & escrow funded' } },
        },
      },
      '/api/contracts/{id}': {
        get: {
          tags: ['Contracts & Proposals'],
          summary: 'Retrieve single contract details with linked project summary',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Contract details object' }, 403: { description: 'Unauthorized' }, 404: { description: 'Not found' } },
        },
        patch: {
          tags: ['Contracts & Proposals'],
          summary: 'Update contract delivery progress percentage or milestone status',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: { 'application/json': { example: { progress: 75, status: 'In Review' } } },
          },
          responses: { 200: { description: 'Updated contract object' }, 400: { description: 'Invalid progress or status' } },
        },
      },
      '/api/contracts/{contractId}/milestones/{milestoneId}/submissions': {
        post: {
          tags: ['Contracts & Proposals'],
          summary: 'Submit or resubmit a contract milestone',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'contractId', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'milestoneId', in: 'path', required: true, schema: { type: 'string', description: 'Stable milestone ID, milestone name, or "current"' } },
          ],
          requestBody: {
            required: true,
            content: { 'application/json': { example: { description: 'Completed the responsive dashboard and API integration.', fileIds: ['f-demo-1'] } } },
          },
          responses: { 201: { description: 'Submission created' }, 400: { description: 'Invalid description, milestone, or file reference' }, 403: { description: 'Unauthorized freelancer or file access' }, 409: { description: 'Duplicate awaiting review or approved milestone' } },
        },
        get: {
          tags: ['Contracts & Proposals'],
          summary: 'View milestone submission history',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'contractId', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'milestoneId', in: 'path', required: true, schema: { type: 'string', description: 'Stable milestone ID, milestone name, or "current"' } },
          ],
          responses: { 200: { description: 'Milestone metadata and submission versions' }, 403: { description: 'Unauthorized contract participant' } },
        },
      },
      '/api/milestone-submissions/{submissionId}': {
        get: {
          tags: ['Contracts & Proposals'],
          summary: 'View authorized milestone submission details',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'submissionId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Submission, attachments, and review history' }, 403: { description: 'Unauthorized contract participant' }, 404: { description: 'Submission not found' } },
        },
      },
      '/api/milestone-submissions/{submissionId}/reviews': {
        post: {
          tags: ['Contracts & Proposals'],
          summary: 'Approve or request revision for a submitted milestone',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'submissionId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: { 'application/json': { example: { decision: 'Revision Requested', comment: 'Please add final API error states and update the test evidence.' } } },
          },
          responses: { 200: { description: 'Review recorded and submission status updated' }, 400: { description: 'Invalid decision or missing revision comment' }, 403: { description: 'Only the contract owner may review' }, 409: { description: 'Submission already reviewed' } },
        },
      },
      '/api/proposals': {
        get: { tags: ['Contracts & Proposals'], summary: 'List submitted project proposals/bids', responses: { 200: { description: 'Proposals array' } } },
        post: {
          tags: ['Contracts & Proposals'],
          summary: 'Submit a new proposal/bid on a project',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { project_id: 'proj-1', project_title: 'SaaS Dashboard Development', bid_amount: '$1,550', duration: '3 Weeks', pitch: 'Production React & TypeScript delivery.' },
              },
            },
          },
          responses: { 201: { description: 'Proposal submitted' } },
        },
      },
      '/api/proposals/{id}/status': {
        patch: {
          tags: ['Contracts & Proposals'],
          summary: 'Accept, shortlist, or decline a proposal',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', default: 'prop-2' } }],
          requestBody: {
            required: true,
            content: { 'application/json': { example: { status: 'Shortlisted' } } },
          },
          responses: { 200: { description: 'Proposal updated' } },
        },
      },
      '/api/time/log': {
        post: {
          tags: ['Time & Wallet'],
          summary: 'Log billable stopwatch time & credit wallet balance',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { seconds: 1800, project_title: 'SaaS Dashboard Development', hourly_rate: 45, formatted_time: '00:30:00' },
              },
            },
          },
          responses: { 200: { description: 'Session logged & wallet credited' } },
        },
      },
      '/api/wallet': {
        get: {
          tags: ['Time & Wallet'],
          summary: 'Get live wallet balance, escrow total, and ledger transactions',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'Wallet summary' } },
        },
      },
      '/api/wallet/withdraw': {
        post: {
          tags: ['Time & Wallet'],
          summary: 'Payouts unavailable until a payout provider is configured',
          security: [{ bearerAuth: [] }],
          responses: { 503: { description: 'Payouts not configured; balance unchanged' } },
        },
      },
      '/api/messages': {
        get: { tags: ['Messages, Files & Escrow'], summary: 'List dynamic message threads & chat history', responses: { 200: { description: 'Threads array' } } },
        post: {
          tags: ['Messages, Files & Escrow'],
          summary: 'Send a chat message to an existing thread or recipient',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                example: { thread_id: 'thread-1', text: 'API check: Milestone PR merged!', project: 'SaaS Dashboard Development' },
              },
            },
          },
          responses: { 201: { description: 'Message sent' } },
        },
      },
      '/api/messages/{id}/read': {
        patch: {
          tags: ['Messages, Files & Escrow'],
          summary: 'Mark a conversation read for the current participant',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Conversation marked read' }, 403: { description: 'Not a conversation participant' } },
        },
      },
      '/api/files': {
        get: { tags: ['Messages, Files & Escrow'], summary: 'List accessible uploaded deliverable files', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Files array' } } },
        post: {
          tags: ['Messages, Files & Escrow'],
          summary: 'Store a project file and metadata in SQLite',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': { example: { name: 'Architecture_Spec_v3.pdf', size: '4.8 MB', projectId: 'proj-1', mimeType: 'application/pdf', contentBase64: 'JVBERi0xLjQ...' } },
            },
          },
          responses: { 201: { description: 'File recorded' } },
        },
      },
      '/api/files/{id}/download': {
        get: {
          tags: ['Messages, Files & Escrow'],
          summary: 'Download an accessible stored project file',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'File content and MIME metadata' }, 403: { description: 'No project access' }, 404: { description: 'File not found' } },
        },
      },
      '/api/team': {
        get: { tags: ['Messages, Files & Escrow'], summary: 'List project team contributors', responses: { 200: { description: 'Team members array' } } },
        post: {
          tags: ['Messages, Files & Escrow'],
          summary: 'Invite a contributor to a project workspace',
          requestBody: {
            required: true,
            content: {
              'application/json': { example: { email: 'kiran@workverse.io', role: 'QA Automation Lead', project: 'SaaS Dashboard Development' } },
            },
          },
          responses: { 201: { description: 'Member invited' } },
        },
      },
      '/api/payments': {
        get: { tags: ['Messages, Files & Escrow'], summary: 'List escrow deposits & milestone releases', responses: { 200: { description: 'Payments array' } } },
      },
      '/api/payments/{id}/release': {
        patch: {
          tags: ['Messages, Files & Escrow'],
          summary: 'Release milestone escrow payment to contractor wallet',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', default: 'tx-102' } }],
          responses: { 200: { description: 'Escrow released' }, 400: { description: 'Already released' } },
        },
      },
      '/api/disputes': {
        get: {
          tags: ['Messages, Files & Escrow'],
          summary: 'List disputes involving the authenticated user',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'Disputes array' } },
        },
        post: {
          tags: ['Messages, Files & Escrow'],
          summary: 'Open a persisted contract dispute and freeze pending payment',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { 'application/json': { example: { contractId: 'cnt-1', reason: 'Deliverable mismatch', notes: 'Milestone requirements were not met.' } } },
          },
          responses: { 201: { description: 'Dispute opened' }, 403: { description: 'No contract access' } },
        },
      },
      '/api/pricing': {
        get: { tags: ['Platform Catalog'], summary: 'List Workverse subscription tiers', responses: { 200: { description: 'Pricing plans' } } },
      },
      '/api/subscriptions': {
        post: {
          tags: ['Platform Catalog'],
          summary: 'Switch workspace back to the Free demo plan',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { 'application/json': { example: { planId: 'free', billingCycle: 'monthly' } } },
          },
          responses: { 200: { description: 'Free plan activated without payment' } },
        },
      },
      '/api/billing/config': {
        get: { tags: ['Platform Catalog'], summary: 'Describe demo-only billing mode', responses: { 200: { description: 'Simulation is always true' } } },
      },
      '/api/billing/checkout': {
        post: {
          tags: ['Platform Catalog'], summary: 'Simulate a plan payment; no real card or money is used', security: [{ bearerAuth: [] }],
          requestBody: { required: true, content: { 'application/json': { example: { planId: 'pro', billingCycle: 'yearly', paymentMethod: 'demo_card' } } } },
          responses: { 201: { description: 'Demo receipt and plan activation' }, 400: { description: 'Invalid demo selection' } },
        },
      },
      '/api/billing/receipts': {
        get: { tags: ['Platform Catalog'], summary: 'List only the signed-in user’s simulated receipts', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Demo receipts' } } },
      },
      '/api/resources': {
        get: { tags: ['Platform Catalog'], summary: 'List Workverse guides & tutorials', responses: { 200: { description: 'Articles array' } } },
      },
      '/api/bookmarks': {
        get: { tags: ['Platform Catalog'], summary: 'List saved talents and project bookmarks', responses: { 200: { description: 'Bookmarks array' } } },
      },
      '/api/bookmarks/toggle': {
        post: {
          tags: ['Platform Catalog'],
          summary: 'Toggle bookmark for a talent or project',
          requestBody: {
            required: true,
            content: { 'application/json': { example: { itemType: 'project', itemId: 'proj-1' } } },
          },
          responses: { 200: { description: 'Bookmark state toggled' } },
        },
      },
      '/api/newsletter': {
        post: {
          tags: ['Platform Catalog'],
          summary: 'Subscribe email address to Workverse Weekly',
          requestBody: {
            required: true,
            content: { 'application/json': { example: { email: 'founder@startup.io' } } },
          },
          responses: { 201: { description: 'Subscribed' } },
        },
      },
      '/api/notifications': {
        get: {
          tags: ['Notifications'],
          summary: 'Fetch notifications and unread count scoped by user and role',
          parameters: [{ name: 'role', in: 'query', schema: { type: 'string', enum: ['client', 'freelancer'] } }],
          responses: { 200: { description: 'Notifications list and unreadCount' } },
        },
      },
      '/api/notifications/read-all': {
        patch: {
          tags: ['Notifications'],
          summary: 'Mark all notifications read for current user/role',
          requestBody: {
            required: false,
            content: { 'application/json': { example: { role: 'client' } } },
          },
          responses: { 200: { description: 'All notifications marked read' } },
        },
      },
      '/api/notifications/{id}/read': {
        patch: {
          tags: ['Notifications'],
          summary: 'Mark a single notification as read',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Notification updated' }, 404: { description: 'Not found' } },
        },
      },
      '/api/notifications/{id}': {
        delete: {
          tags: ['Notifications'],
          summary: 'Delete/dismiss a notification permanently',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Notification deleted' }, 404: { description: 'Not found' } },
        },
      },
      '/api/audit-logs': {
        get: {
          tags: ['Audit & Compliance'],
          summary: 'Retrieve compliance audit trail logs with filtering',
          parameters: [
            { name: 'action', in: 'query', schema: { type: 'string' } },
            { name: 'entity_type', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
          ],
          responses: { 200: { description: 'Array of audit log entries' } },
        },
        post: {
          tags: ['Audit & Compliance'],
          summary: 'Log a custom audit or security telemetry event',
          requestBody: {
            required: true,
            content: { 'application/json': { example: { action: 'security.check', entity_type: 'device', details: 'Automated scan' } } },
          },
          responses: { 201: { description: 'Audit log event recorded' } },
        },
      },
      '/api/finances/export': {
        get: {
          tags: ['Audit & Compliance'],
          summary: 'Export complete wallet transaction & escrow ledger as RFC 4180 CSV',
          parameters: [{ name: 'format', in: 'query', schema: { type: 'string', default: 'csv' } }],
          responses: { 200: { description: 'Raw CSV file stream' } },
        },
      },
      '/api/productivity/workspace': {
        get: {
          tags: ['Productivity Suite'],
          summary: 'Load productivity data for projects and contracts visible to the authenticated user',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'Workspace projects, tasks, contracts, feedback, budgets, opportunities, and active timer' }, 401: { description: 'Authentication required' } },
        },
      },
      '/api/productivity/calendar': {
        get: {
          tags: ['Productivity Suite'],
          summary: 'Fetch project, task, and reminder deadlines visible to the current user',
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: 'Calendar deadline events' }, 401: { description: 'Authentication required' } },
        },
      },
      '/api/productivity/reminders': {
        get: { tags: ['Productivity Suite'], summary: 'List the current user’s reminders', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Reminder list' } } },
        post: { tags: ['Productivity Suite'], summary: 'Create a personal reminder, optionally linked to an accessible project or task', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Reminder created' }, 400: { description: 'Invalid reminder' } } },
      },
      '/api/productivity/reminders/{id}': {
        patch: { tags: ['Productivity Suite'], summary: 'Complete, reopen, or dismiss an owned reminder', security: [{ bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Reminder updated' }, 404: { description: 'Reminder not found' } } },
      },
      '/api/productivity/tasks/{id}/deadline': {
        patch: { tags: ['Productivity Suite'], summary: 'Set or clear a task deadline in the user’s workspace', security: [{ bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Task deadline updated' }, 404: { description: 'Task not found' } } },
      },
      '/api/productivity/time': {
        get: { tags: ['Productivity Suite'], summary: 'Get private time entries and daily/weekly summaries (freelancers)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Time entries, active timer, and summaries' }, 403: { description: 'Freelancer role required' } } },
      },
      '/api/productivity/time/start': {
        post: { tags: ['Productivity Suite'], summary: 'Start a timer for an accessible freelancer project or contract', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Timer started' }, 409: { description: 'A timer is already open' } } },
      },
      '/api/productivity/time/{id}/{action}': {
        patch: { tags: ['Productivity Suite'], summary: 'Pause, resume, or stop an owned time entry', security: [{ bearerAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'action', in: 'path', required: true, schema: { type: 'string', enum: ['pause', 'resume', 'stop'] } }], responses: { 200: { description: 'Timer updated' }, 409: { description: 'Invalid timer transition' } } },
      },
      '/api/productivity/budgets/{projectId}': {
        get: { tags: ['Productivity Suite'], summary: 'Read an accessible project budget and transaction history', security: [{ bearerAuth: [] }], parameters: [{ name: 'projectId', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Budget summary' }, 404: { description: 'Project not found' } } },
        put: { tags: ['Productivity Suite'], summary: 'Set or update a budget for a client-owned project', security: [{ bearerAuth: [] }], parameters: [{ name: 'projectId', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Budget updated' }, 403: { description: 'Client role required' } } },
      },
      '/api/productivity/budgets/{projectId}/transactions': {
        post: { tags: ['Productivity Suite'], summary: 'Record a payment or expense against a client-owned project', security: [{ bearerAuth: [] }], parameters: [{ name: 'projectId', in: 'path', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Transaction recorded' }, 403: { description: 'Client role required' } } },
      },
      '/api/productivity/feedback': {
        get: { tags: ['Productivity Suite'], summary: 'Read project reviews and verified freelancer feedback', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Review list' } } },
        post: { tags: ['Productivity Suite'], summary: 'Review a freelancer after a completed project (clients)', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Review created' }, 409: { description: 'Project has already been reviewed' } } },
      },
      '/api/productivity/proposal-draft': {
        post: { tags: ['Productivity Suite'], summary: 'Generate an editable template-based proposal draft (freelancers)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Structured draft and improvement suggestions' }, 403: { description: 'Freelancer role required' } } },
      },
    },
  };
}

module.exports = { getOpenApiSpec };

