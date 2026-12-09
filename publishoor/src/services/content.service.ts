import { writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { generateBlogPost, type BlogPostData } from '../templates/blog-template.js';
import { generatePortfolioProject, type PortfolioProjectData } from '../templates/portfolio-template.js';
import { slugify, generateUniqueFilename } from '../utils/slug.js';
import { splitFrontmatter, serializeDocument } from '../utils/frontmatter.js';

export class ContentService {
  private basePath: string;
  
  constructor(basePath?: string) {
    this.basePath = basePath || join(process.cwd(), 'src', 'content');
  }
  async saveWriting(data: BlogPostData): Promise<string> {
    const markdown = generateBlogPost(data);
    const slug = slugify(data.title);
    const writingDir = join(this.basePath, 'writing');
    
    if (!existsSync(writingDir)) {
      mkdirSync(writingDir, { recursive: true });
    }
    
    const existingFiles = readdirSync(writingDir)
      .filter(f => f.endsWith('.md'))
      .map(f => f.replace('.md', ''));
    
    const filename = generateUniqueFilename(slug, existingFiles);
    const filepath = join(writingDir, filename);
    
    writeFileSync(filepath, markdown, 'utf-8');
    return filepath;
  }
  
  async saveWork(data: PortfolioProjectData): Promise<string> {
    const markdown = generatePortfolioProject(data);
    const slug = slugify(data.title);
    const workDir = join(this.basePath, 'work');
    
    if (!existsSync(workDir)) {
      mkdirSync(workDir, { recursive: true });
    }
    
    const existingFiles = readdirSync(workDir)
      .filter(f => f.endsWith('.md'))
      .map(f => f.replace('.md', ''));
    
    const filename = generateUniqueFilename(slug, existingFiles);
    const filepath = join(workDir, filename);
    
    writeFileSync(filepath, markdown, 'utf-8');
    return filepath;
  }
  
  updateWriting(slug: string, updates: { title?: string; content?: string }): string {
    const filepath = join(this.basePath, 'writing', `${slug}.md`);
    if (!existsSync(filepath)) {
      throw new Error(`Post not found: ${slug}`);
    }
    const { frontmatter, body } = splitFrontmatter(readFileSync(filepath, 'utf-8'));
    if (updates.title !== undefined) {
      this.setEntry(frontmatter, 'title', updates.title);
    }
    const newBody = updates.content !== undefined ? updates.content : body;
    writeFileSync(filepath, serializeDocument(frontmatter, newBody), 'utf-8');
    return filepath;
  }

  updateWork(slug: string, updates: { title?: string; content?: string }): string {
    const filepath = join(this.basePath, 'work', `${slug}.md`);
    if (!existsSync(filepath)) {
      throw new Error(`Project not found: ${slug}`);
    }
    const { frontmatter, body } = splitFrontmatter(readFileSync(filepath, 'utf-8'));
    if (updates.title !== undefined) {
      this.setEntry(frontmatter, 'title', updates.title);
    }
    const newBody = updates.content !== undefined ? updates.content : body;
    writeFileSync(filepath, serializeDocument(frontmatter, newBody), 'utf-8');
    return filepath;
  }

  private setEntry(frontmatter: { entries: Array<{ key: string; value: string }> }, key: string, value: string): void {
    const existing = frontmatter.entries.find(e => e.key === key);
    if (existing) {
      existing.value = value;
    } else {
      frontmatter.entries.push({ key, value });
    }
  }

  async listWriting(): Promise<Array<{title: string, slug: string, pubDate: string}>> {
    const writingDir = join(this.basePath, 'writing');
    if (!existsSync(writingDir)) return [];
    
    const files = readdirSync(writingDir).filter(f => f.endsWith('.md'));
    return files.map(file => {
      const content = readFileSync(join(writingDir, file), 'utf-8');
      const titleMatch = content.match(/^title:\s*"?([^"\r\n]+)"?\s*$/m);
      const dateMatch = content.match(/^pubDate: (\d{4}-\d{2}-\d{2})/m);
      
      return {
        title: titleMatch ? titleMatch[1].trim() : 'Untitled',
        slug: file.replace('.md', ''),
        pubDate: dateMatch ? dateMatch[1] : ''
      };
    });
  }
  
  async listWork(): Promise<Array<{title: string, slug: string, featured: boolean}>> {
    const workDir = join(this.basePath, 'work');
    if (!existsSync(workDir)) return [];
    
    const files = readdirSync(workDir).filter(f => f.endsWith('.md'));
    return files.map(file => {
      const content = readFileSync(join(workDir, file), 'utf-8');
      const titleMatch = content.match(/^title:\s*"?([^"\r\n]+)"?\s*$/m);
      const featuredMatch = content.match(/^featured: (true|false)/m);
      
      return {
        title: titleMatch ? titleMatch[1].trim() : 'Untitled',
        slug: file.replace('.md', ''),
        featured: featuredMatch ? featuredMatch[1] === 'true' : false
      };
    });
  }
}
