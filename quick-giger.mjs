#!/usr/bin/env node

import { config } from 'dotenv';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import open from 'open';

const VERSION = '0.1.0';

process.on('unhandledRejection', error => {
  console.error('Unhandled rejection, aborting', error);
  process.exit(1);
});

process.on('uncaughtException', error => {
  console.error('Unhandled exception, aborting', error);
  process.exit(1);
});

const quickGigerRcPath = path.join(homedir(), '.quickgigerrc');

/**
 * Set token in .quickgigerrc file
 * @param {string} token - The auth token to store
 */
function setToken(token) {
  const content = `GIGER_AUTH_TOKEN=${token}\n`;
  writeFileSync(quickGigerRcPath, content, { mode: 0o600 });
  console.log('→ Token saved to ~/.quickgigerrc');
}

/**
 * Read token from .quickgigerrc file
 * @returns {string|null} The token or null if not found
 */
function getTokenFromRc() {
  try {
    const content = readFileSync(quickGigerRcPath, 'utf8');
    // Handle both quoted and unquoted values (unquoted values extend to end of line or comment)
    const match = content.match(/GIGER_AUTH_TOKEN=(?:"([^"]*)"|([^\n#]+))/);
    return match ? (match[1] || match[2]).trim() : null;
  } catch (error) {
    return null;
  }
}

// Parse command line arguments
const { values } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    help: { type: 'boolean', short: 'h' },
    version: { type: 'boolean' },
    deploy: { type: 'boolean', default: false },
    verbose: { type: 'boolean', short: 'v' },
    token: { type: 'string' },
    insecure: { type: 'boolean', default: true },
  },
});

const isInsecure = values.insecure || false;

// Handle insecure SSL connections
if (isInsecure) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

// Handle token option
if (values.token) {
  setToken(values.token);
  process.exit(0);
}

// Load environment variables from .quickgigerrc
config({ path: quickGigerRcPath });

const isVerbose = values.verbose || false;

if (values.version) {
  console.log('→ Version:', VERSION);
  process.exit(0);
}

if (values.help) {
  console.log(
    [
      '',
      'Quick Giger - Deploy service to Giger.',
      'Quick start:',
      '  $ npm install',
      '  $ npm link',
      '  $ quick-giger --deploy',
      'Note: Set GIGER_AUTH_TOKEN in ~/.quickgigerrc',
      '',
      'Arguments:',
      '  --deploy           Deploy services to Giger',
      '  --help, -h         Show this help message',
      '  --version          Show version',
      '  --verbose, -v      Enable verbose output',
      '  --token TOKEN      Set GIGER_AUTH_TOKEN in ~/.quickgigerrc',
      '  --insecure         Disable SSL certificate verification',
      '',
      'Usage:',
      '',
      '  Deploy services:',
      '  $ quick-giger --deploy',
      '',
      '  Generate curl command (dry run):',
      '  $ quick-giger',
      '',
    ].join('\n'),
  );
  process.exit(0);
}

// --- DEPLOY FUNCTIONALITY

async function handleDeploy() {
  const shouldDeploy = values.deploy;

  console.log(shouldDeploy
    ? '→ Starting deploy process...'
    : '→ Preparing deploy command...');

  // Check for GIGER_AUTH_TOKEN
  let gigerAuthToken = process.env.GIGER_AUTH_TOKEN;

  // If not found in env, try reading from .quickgigerrc directly
  if (!gigerAuthToken) {
    gigerAuthToken = getTokenFromRc();
  }

  // If still not found, open the URL to get the token
  if (!gigerAuthToken) {
    console.log('  GIGER_AUTH_TOKEN not found. Opening https://giger.giger.deel/environments');
    console.log('  After getting your token, set it with: quick-giger --token YOUR_TOKEN');
    await open('https://giger.giger.deel/environments');
    process.exit(0);
  }

  if (isVerbose) {
    console.log('  [verbose] GIGER_AUTH_TOKEN is set');
  }

  // Fetch repositories
  console.log('  Fetching repositories...');
  const repositories = await fetchRepositories(gigerAuthToken, isVerbose);

  // Get hr-suite current branch
  console.log('  Getting hr-suite current branch...');
  const hrSuiteBranch = await getHrSuiteBranch(isVerbose);
  console.log(`  hr-suite branch: ${hrSuiteBranch}`);

  // Parse service SHAs
  console.log('  Parsing service SHAs...');
  const services = await parseServiceShas(repositories, hrSuiteBranch, isVerbose);

  // Build deploy payload
  console.log('  Building deploy payload...');
  const payload = buildDeployPayload(services, isVerbose);

  // Get hr-suite sha for validation
  const hrSuiteService = services.find(s => s.name === 'hr-suite');
  const hrSuiteSha = hrSuiteService ? hrSuiteService.sha : null;

  // Call deploy API or output curl command
  if (shouldDeploy) {
    console.log('→ Creating Giger ...!');
    await createGiger(payload, gigerAuthToken, hrSuiteSha, isVerbose);
    console.log('→ Giger created successfully!');

    // Open environments page
    console.log('  Opening environments page...');
    await open('https://giger.giger.deel/environments');
  } else {
    console.log('  Generating curl command...');
    const curlCommand = generateCurlCommand(payload, gigerAuthToken);
    console.log('\n→ Curl command:\n');
    console.log(curlCommand);
  }
}

/**
 * Fetch repositories from Giger API
 * @param {string} authToken - OAuth2 proxy cookie token
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<Record<string, Array<{name: string, sha: string, timestamp: string}>>}
 */
async function fetchRepositories(authToken, verbose = false) {
  const url = 'https://giger.giger.deel/admin/api/deploy/repositories';

  if (verbose) {
    console.log(`  [verbose] Fetching from: ${url}`);
  }

  const response = await fetch(url, {
    method: 'GET',
    headers: { Cookie: `_oauth2_proxy=${authToken}` },
  });

  if (response.status !== 200) {
    throw new Error(
      `Failed to fetch repositories: ${response.status} ${response.statusText}`,
    );
  }

  const repositories = await response.json();

  if (verbose) {
    const serviceCount = Object.keys(repositories).length;
    console.log(`  [verbose] Found ${serviceCount} repositories`);
  }

  return repositories;
}

/**
 * Get current git branch from hr-suite repository
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<string>}
 */
async function getHrSuiteBranch(verbose = false) {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const possiblePaths = [
    path.join(currentDir, '..', 'hr-suite'),
    path.join(process.cwd(), '..', 'hr-suite'),
    path.join(homedir(), 'projects', 'deel', 'hr-suite'),
    path.join(homedir(), 'hr-suite'),
  ];

  for (const hrSuitePath of possiblePaths) {
    if (verbose) {
      console.log(`  [verbose] Checking path: ${hrSuitePath}`);
    }
    try {
      const result = execSync('git rev-parse --abbrev-ref HEAD', {
        cwd: hrSuitePath,
        encoding: 'utf8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      const branch = result.trim();
      if (verbose) {
        console.log(`  [verbose] Found hr-suite at: ${hrSuitePath} (branch: ${branch})`);
      }
      return branch;
    } catch (error) {
      if (verbose) {
        console.log(`  [verbose] Path not found or not a git repo: ${hrSuitePath}`);
      }
      // Continue to next path
    }
  }

  console.warn('  Warning: Could not find hr-suite repository, defaulting to "dev"');
  return 'dev';
}

/**
 * Parse repositories JSON and extract SHAs
 * @param {Record<string, Array<{name: string, sha: string, timestamp: string}>>} repositories
 * @param {string} hrSuiteBranch
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<Array<{name: string, branch: string, sha: string}>>}
 */
async function parseServiceShas(repositories, hrSuiteBranch, verbose = false) {
  const services = [];

  for (const [serviceName, branches] of Object.entries(repositories)) {
    let branchName = 'dev';
    let sha = null;
    let latestTimestamp = null;

    if (verbose) {
      console.log(`  [verbose] Processing service: ${serviceName} (${branches.length} branches available)`);
    }

    // For hr-suite, use the current branch
    if (serviceName === 'hr-suite') {
      // Find branch matching hrSuiteBranch
      for (const branch of branches) {
        if (branch.name === hrSuiteBranch) {
          const branchTimestamp = new Date(branch.timestamp).getTime();
          if (!latestTimestamp || branchTimestamp > latestTimestamp) {
            latestTimestamp = branchTimestamp;
            sha = branch.sha;
            branchName = branch.name;
          }
        }
      }

      // Fallback to dev if branch not found
      if (!sha) {
        console.warn(
          `  Warning: Branch "${hrSuiteBranch}" not found for hr-suite, falling back to "dev"`,
        );
        const devBranch = branches.find(b => b.name === 'dev');
        if (devBranch) {
          sha = devBranch.sha;
          branchName = 'dev';
        }
      }
    } else {
      // For all other services, use dev branch
      const devBranch = branches.find(b => b.name === 'dev');
      if (devBranch) {
        sha = devBranch.sha;
        branchName = 'dev';
      }
    }

    if (sha) {
      if (verbose) {
        console.log(`  [verbose] Selected: ${serviceName} -> branch: ${branchName}, sha: ${sha.substring(0, 7)}`);
      }
      services.push({
        name: serviceName,
        branch: branchName,
        sha,
      });
    } else {
      console.warn(`  Warning: Could not find SHA for service "${serviceName}"`);
    }
  }

  if (verbose) {
    console.log(`  [verbose] Total services to deploy: ${services.length}`);
  }

  return services;
}

/**
 * Build deploy API payload
 * @param {Array<{name: string, branch: string, sha: string}>} services
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Object}
 */
function buildDeployPayload(services, verbose = false) {
  // Create expiry date (7 days from now)
  const expiry = new Date();
  expiry.setDate(expiry.getDate() + 7);
  const expiryString = expiry.toISOString();

  if (verbose) {
    console.log(`  [verbose] Expiry date: ${expiryString}`);
  }

  // Generate title from hr-suite branch if available
  const hrSuiteService = services.find(s => s.name === 'hr-suite');
  const title = hrSuiteService
    ? `[QG] ${hrSuiteService.branch}`
    : `auto-deploy-${Date.now()}`;

  if (verbose) {
    console.log(`  [verbose] Deploy title: ${title}`);
  }

  // Map services to deploy API format
  const deployServices = services.map(service => ({
    name: service.name,
    branch: service.name === 'hr-suite' ? service.branch : 'dev',
    follow: service.name === 'hr-suite',
    sha: service.sha,
    chartVersion: service.name === 'backend' || service.name === 'benefits' ||
                  service.name === 'employment' || service.name === 'eor-experience' ||
                  service.name === 'mobility' || service.name === 'fx-rate-mesh' ||
                  service.name === 'pdf' || service.name === 'mail' ||
                  service.name === 'email-template-manager' || service.name === 'upload' ||
                  service.name === 'deel-gateway' || service.name === 'hr-suite'
                  ? '1.0.0' : '',
  }));

  return {
    title,
    expiry: expiryString,
    services: deployServices,
    databases: ['deel_all3m_pg16', 'mail_empty_pg16', 'spicedb_allfull_pg16'],
    natsJetstreamConfigVersion: '1.0.0',
    enableNatsPersistentStorage: false,
    deploymentStrategy: 'v6',
    values: {
      backend: {
        deployment: {
          env: {
            LOG_LEVEL: 'info',
          },
        },
        natsStreams: {
          legacyGeneral: {
            enabled: true,
          },
        },
      },
      payrollProcessingWorker: { natsStreams: {} },
      payrollDataSyncHub: { natsStreams: {} },
      adjustments: { natsStreams: {} },
      'eor-experience': { natsStreams: {} },
      expenseCards: { natsStreams: {} },
      'earned-wage-access': { natsStreams: {} },
      'ops-workbench': { natsStreams: {} },
      treasury: { natsStreams: {} },
      mobility: { natsStreams: {} },
      onboarding: { natsStreams: {} },
      payments: { natsStreams: {} },
      'payments-admin': { natsStreams: {} },
      'payments-orchestrator': { natsStreams: {} },
      verifications: { natsStreams: {} },
      'payroll-inputs-core': { natsStreams: {} },
      ats: { natsStreams: {} },
      'time-off': { natsStreams: {} },
      'time-tracking': { natsStreams: {} },
      'payroll-g2n': { natsStreams: {} },
      'payroll-control-center': { natsStreams: {} },
      employment: { natsStreams: {} },
      etl: { natsStreams: {} },
      'general-ledger': { natsStreams: {} },
      peo: { natsStreams: {} },
      benefits: { natsStreams: {} },
      integrations: { natsStreams: {} },
      'ai-core': { natsStreams: {} },
      'plugins-platform': { natsStreams: {} },
      'payroll-management': { natsStreams: {} },
      'prm-experience-api': { natsStreams: {} },
      'payroll-change-logs': { natsStreams: {} },
      cdd: { natsStreams: {} },
      'hr-suite': {
        natsStreams: {
          default: {
            enabled: true,
          },
        },
      },
      'wallets-management': { natsStreams: {} },
      'output-payroll-components': { natsStreams: {} },
    },
  };
}

/**
 * Generate curl command for deploy API
 * @param {Object} payload
 * @param {string} authToken
 * @returns {string}
 */
function generateCurlCommand(payload, authToken) {
  const url = 'https://giger.giger.deel/admin/api/deploy';
  const jsonPayload = JSON.stringify(payload);

  // Escape single quotes in the JSON payload for shell safety
  const escapedPayload = jsonPayload.replace(/'/g, "'\\''");

  return `curl -X POST '${url}' \\
  -H 'Content-Type: application/json' \\
  -H 'Cookie: _oauth2_proxy=${authToken}' \\
  -d '${escapedPayload}'`;
}

/**
 * Call deploy API
 * @param {Object} payload
 * @param {string} authToken
 * @param {string|null} hrSuiteSha - Expected hr-suite SHA to validate in response
 * @param {boolean} verbose - Enable verbose logging
 * @returns {Promise<Object>} Deploy result
 */
async function createGiger(payload, authToken, hrSuiteSha = null, verbose = false) {
  const url = 'https://giger.giger.deel/admin/api/deploy';

  if (verbose) {
    console.log(`  [verbose] POST ${url}`);
    console.log(`  [verbose] Payload size: ${JSON.stringify(payload).length} bytes`);
    console.log(`  [verbose] Services in payload: ${payload.services.length}`);
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: `_oauth2_proxy=${authToken}` },
    body: JSON.stringify(payload),
  });

  if (verbose) {
    console.log(`  [verbose] Response status: ${response.status} ${response.statusText}`);
  }

  if (response.status !== 200 && response.status !== 201) {
    const errorText = await response.text().catch(() => 'Unknown error');
    throw new Error(
      `Failed to deploy: ${response.status} ${response.statusText}\n${errorText}`,
    );
  }

  const result = await response.json().catch(() => ({}));
  console.log('  Deploy response:', JSON.stringify(result, null, 2));

  const gigerNamespace = result?.namespace;
  if (gigerNamespace) {
    console.log(`https://giger.giger.deel/environments/${gigerNamespace}/status`);
  }

  return result;
}

// Handle deploy mode (or dry run mode when deploy is false)
if (values.deploy !== undefined) {
  await handleDeploy();
  process.exit(0);
}
