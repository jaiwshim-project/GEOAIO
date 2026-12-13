import { dentalFaqError } from '@/lib/dental-faq';
import { dentalLengthError } from './dental-length';

type ArticleInput = {
  title: string;
  content: string;
  category: string;
  tag?: string;
  summary?: string;
  targetKeyword?: string;
  historyId?: string;
  hashtags?: string[];
  metadata?: Record<string, unknown>;
  masterId?: string;
  userId?: string;
};

export function blogArticleRow(post: ArticleInput) {
  const error = dentalFaqError(post.category, post.content) || dentalLengthError(post.category, post.tag || '', post.title, post.content);
  if (error) throw new Error(error);
  const metadata = post.metadata || {};
  return {
    title: post.title,
    content: post.content,
    category: post.category,
    tags: post.hashtags || [],
    metadata,
    master_id: post.masterId || null,
    author: JSON.stringify({
      tag: post.tag || '',
      summary: post.summary || ((!metadata.lang || metadata.lang === 'ko') && typeof metadata.editorialSummary === 'string' ? metadata.editorialSummary : ''),
      targetKeyword: post.targetKeyword || '',
      historyId: post.historyId || '',
      ...(post.userId && { userId: post.userId }),
      metadata,
    }),
  };
}
