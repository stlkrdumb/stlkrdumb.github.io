import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { ContentService } from '../src/services/content.service.js';

describe('ContentService', () => {
  let service: ContentService;
  const testDir = join(process.cwd(), 'test-content');
  
  beforeEach(() => {
    service = new ContentService(testDir);
    mkdirSync(join(testDir, 'writing'), { recursive: true });
    mkdirSync(join(testDir, 'work'), { recursive: true });
  });
  
  afterEach(() => {
    rmSync(testDir, { recursive: true, force: true });
  });
  
  it('saves a blog post', async () => {
    const filepath = await service.saveWriting({
      title: 'Test Post',
      description: 'A test',
      content: '# Hello\n\nWorld.'
    });
    
    expect(filepath).toContain('test-post.md');
  });
  
  it('lists writing posts', async () => {
    await service.saveWriting({
      title: 'Test Post',
      description: 'A test',
      content: '# Hello'
    });
    
    const posts = await service.listWriting();
    expect(posts).toHaveLength(1);
    expect(posts[0].title).toBe('Test Post');
  });

  it('updates content while preserving frontmatter', async () => {
    const filepath = await service.saveWriting({
      title: 'Test Post',
      description: 'A test',
      content: '# Old body'
    });

    service.updateWriting('test-post', { content: '# New body' });

    const contents = readFileSync(filepath, 'utf-8');
    expect(contents.startsWith('---')).toBe(true);
    expect(contents).toContain('# New body');
    expect(contents).not.toContain('# Old body');
    // The serializer writes simple values bare (unquoted).
    expect(contents).toMatch(/^title:\s*"?Test Post"?\s*$/m);
  });

  it('updates the title', async () => {
    const filepath = await service.saveWriting({
      title: 'Old Title',
      description: 'A test',
      content: '# Body'
    });

    service.updateWriting('old-title', { title: 'New Title' });

    const posts = await service.listWriting();
    expect(posts).toHaveLength(1);
    expect(posts[0].title).toBe('New Title');
  });

  it('throws when updating a missing post', async () => {
    expect(() => service.updateWriting('nope', { title: 'x' })).toThrow(/not found/i);
  });

  it('lists posts with unquoted titles', async () => {
    writeFileSync(
      join(testDir, 'writing', 'unquoted.md'),
      '---\ntitle: Unquoted Title\npubDate: 2026-01-01\n---\n\n# Body\n'
    );

    const posts = await service.listWriting();
    expect(posts).toHaveLength(1);
    expect(posts[0].title).toBe('Unquoted Title');
  });

  it('updates a work project', async () => {
    const filepath = await service.saveWork({
      title: 'Test Project',
      description: 'A test',
      heroImage: '../../assets/portfolio/test.png',
      techStack: ['React'],
      challenge: 'c',
      approach: 'a',
      outcome: 'o'
    });

    service.updateWork('test-project', { title: 'Renamed Project' });

    const projects = await service.listWork();
    expect(projects).toHaveLength(1);
    expect(projects[0].title).toBe('Renamed Project');
    expect(readFileSync(filepath, 'utf-8')).toContain('Renamed Project');
  });

  it('throws when updating a missing work project', () => {
    expect(() => service.updateWork('nope', { title: 'x' })).toThrow(/not found/i);
  });
});
