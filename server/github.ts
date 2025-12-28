// GitHub integration for pushing code to repository
import { Octokit } from '@octokit/rest';
import * as fs from 'fs';
import * as path from 'path';

let connectionSettings: any;

async function getAccessToken() {
  if (connectionSettings && connectionSettings.settings.expires_at && new Date(connectionSettings.settings.expires_at).getTime() > Date.now()) {
    return connectionSettings.settings.access_token;
  }
  
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=github',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  const accessToken = connectionSettings?.settings?.access_token || connectionSettings.settings?.oauth?.credentials?.access_token;

  if (!connectionSettings || !accessToken) {
    throw new Error('GitHub not connected');
  }
  return accessToken;
}

export async function getGitHubClient() {
  const accessToken = await getAccessToken();
  return new Octokit({ auth: accessToken });
}

export async function getGitHubUser() {
  const octokit = await getGitHubClient();
  const { data } = await octokit.users.getAuthenticated();
  return data;
}

export async function createOrGetRepo(repoName: string, isPrivate: boolean = true) {
  const octokit = await getGitHubClient();
  const user = await getGitHubUser();
  
  try {
    const { data } = await octokit.repos.get({
      owner: user.login,
      repo: repoName,
    });
    return { repo: data, created: false };
  } catch (error: any) {
    if (error.status === 404) {
      // Create repo with auto_init to create initial commit (required for empty repos)
      const { data } = await octokit.repos.createForAuthenticatedUser({
        name: repoName,
        private: isPrivate,
        description: 'ekspert.ai - AI-Powered Company Profile Builder with Bid Assistant',
        auto_init: true, // This creates an initial commit with README
      });
      // Wait a moment for GitHub to process
      await new Promise(resolve => setTimeout(resolve, 2000));
      return { repo: data, created: true };
    }
    throw error;
  }
}

// Files and directories to exclude from GitHub push
const EXCLUDED_PATTERNS = [
  'node_modules',
  '.git',
  '.replit',
  'replit.nix', 
  '.cache',
  'dist',
  '.upm',
  '.config',
  '.env',
  '.env.local',
  'attached_assets',
  'generated-icon.png',
  '*.log',
  '.DS_Store',
  'server/public',
  'vite.config.ts.*',
  '*.tar.gz',
];

function shouldExclude(fileName: string, relativePath: string): boolean {
  for (const pattern of EXCLUDED_PATTERNS) {
    if (pattern.startsWith('*')) {
      const ext = pattern.slice(1);
      if (fileName.endsWith(ext)) return true;
    } else if (fileName === pattern || relativePath.startsWith(pattern)) {
      return true;
    }
  }
  // Also skip hidden files/directories
  if (fileName.startsWith('.') && fileName !== '.gitignore') return true;
  return false;
}

function getAllFiles(dirPath: string, arrayOfFiles: string[] = [], basePath: string = dirPath): string[] {
  const files = fs.readdirSync(dirPath);

  files.forEach((file) => {
    const fullPath = path.join(dirPath, file);
    const relativePath = path.relative(basePath, fullPath);
    
    if (shouldExclude(file, relativePath)) {
      return;
    }
    
    if (fs.statSync(fullPath).isDirectory()) {
      getAllFiles(fullPath, arrayOfFiles, basePath);
    } else {
      arrayOfFiles.push(relativePath);
    }
  });

  return arrayOfFiles;
}

export async function pushToGitHub(repoName: string, commitMessage: string = 'Update from ekspert.ai') {
  const octokit = await getGitHubClient();
  const user = await getGitHubUser();
  
  // Create or get repo
  const { repo, created } = await createOrGetRepo(repoName);
  
  // Get all files
  const projectRoot = process.cwd();
  const files = getAllFiles(projectRoot);
  
  // Check if repo is empty and needs initialization
  let baseSha: string | undefined;
  let baseTreeSha: string | undefined;
  let isEmptyRepo = false;
  
  try {
    const { data: ref } = await octokit.git.getRef({
      owner: user.login,
      repo: repoName,
      ref: `heads/${repo.default_branch || 'main'}`,
    });
    baseSha = ref.object.sha;
    
    const { data: commit } = await octokit.git.getCommit({
      owner: user.login,
      repo: repoName,
      commit_sha: baseSha,
    });
    baseTreeSha = commit.tree.sha;
  } catch (error: any) {
    // New repo with no commits - we need to initialize it first
    isEmptyRepo = true;
    console.log(`[GitHub] Repository ${repoName} is empty, initializing with README...`);
    
    // Use Contents API to create initial README (works on empty repos)
    try {
      await octokit.repos.createOrUpdateFileContents({
        owner: user.login,
        repo: repoName,
        path: 'README.md',
        message: 'Initial commit',
        content: Buffer.from('# ekspert.ai\n\nAI-Powered Company Profile Builder with Bid Assistant\n').toString('base64'),
      });
      
      // Wait and get the new ref
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const { data: ref } = await octokit.git.getRef({
        owner: user.login,
        repo: repoName,
        ref: 'heads/main',
      });
      baseSha = ref.object.sha;
      
      const { data: commit } = await octokit.git.getCommit({
        owner: user.login,
        repo: repoName,
        commit_sha: baseSha,
      });
      baseTreeSha = commit.tree.sha;
    } catch (initError) {
      console.error('[GitHub] Failed to initialize empty repo:', initError);
      throw new Error('Failed to initialize empty repository');
    }
  }
  
  // Create blobs for all files
  const treeItems: { path: string; mode: '100644'; type: 'blob'; sha: string }[] = [];
  
  for (const filePath of files) {
    const fullPath = path.join(projectRoot, filePath);
    const content = fs.readFileSync(fullPath);
    const base64Content = content.toString('base64');
    
    const { data: blob } = await octokit.git.createBlob({
      owner: user.login,
      repo: repoName,
      content: base64Content,
      encoding: 'base64',
    });
    
    treeItems.push({
      path: filePath,
      mode: '100644',
      type: 'blob',
      sha: blob.sha,
    });
  }
  
  // Create tree (don't use base_tree for new empty repos)
  const treeParams: any = {
    owner: user.login,
    repo: repoName,
    tree: treeItems,
  };
  if (baseTreeSha) {
    treeParams.base_tree = baseTreeSha;
  }
  const { data: tree } = await octokit.git.createTree(treeParams);
  
  // Create commit
  const commitData: any = {
    owner: user.login,
    repo: repoName,
    message: commitMessage,
    tree: tree.sha,
  };
  
  if (baseSha) {
    commitData.parents = [baseSha];
  }
  
  const { data: newCommit } = await octokit.git.createCommit(commitData);
  
  // Update or create reference
  try {
    await octokit.git.updateRef({
      owner: user.login,
      repo: repoName,
      ref: `heads/${repo.default_branch || 'main'}`,
      sha: newCommit.sha,
    });
  } catch (error) {
    await octokit.git.createRef({
      owner: user.login,
      repo: repoName,
      ref: `refs/heads/main`,
      sha: newCommit.sha,
    });
  }
  
  return {
    url: repo.html_url,
    created,
    filesCount: files.length,
    commitSha: newCommit.sha,
  };
}
