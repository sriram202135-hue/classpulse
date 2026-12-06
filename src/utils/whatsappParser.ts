import { ClassPost, PostCategory, PostPriority, StudentReceiptRow } from '../types/classHub';
import { formatReminderMessage } from './classAnalytics';

export interface ParsedWhatsAppDraft {
  category: PostCategory;
  title: string;
  description: string;
  priority: PostPriority;
  dueOrEventAt: string;
  venue: string;
  formUrl: string;
  requiresSubmission: boolean;
}

export function parseWhatsAppMessage(rawText: string): ParsedWhatsAppDraft {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .replace(/^\[\d{1,2}[:/]\d{1,2}.*?\]\s*[^:]+:\s*/gm, '')
    .trim();

  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const urlMatch = cleaned.match(/https?:\/\/[^\s]+/i);
  const detectedUrl = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : '';
  const isGoogleForm = /docs\.google\.com\/forms|forms\.gle/i.test(detectedUrl);

  const lower = cleaned.toLowerCase();

  let category: PostCategory = 'notice';
  if (isGoogleForm || lower.includes('google form') || lower.includes('fill the form')) {
    category = 'form';
  } else if (
    lower.includes('register') ||
    lower.includes('event') ||
    lower.includes('hackathon') ||
    lower.includes('seminar') ||
    lower.includes('auditorium') ||
    lower.includes('workshop')
  ) {
    category = 'event';
  } else if (
    lower.includes('submit') ||
    lower.includes('submission') ||
    lower.includes('deadline') ||
    lower.includes('assignment') ||
    lower.includes('lab record') ||
    lower.includes('due')
  ) {
    category = 'task';
  }

  let priority: PostPriority = 'normal';
  if (
    lower.includes('urgent') ||
    lower.includes('asap') ||
    lower.includes('mandatory') ||
    lower.includes('last date') ||
    lower.includes('immediately')
  ) {
    priority = 'urgent';
  } else if (lower.includes('important') || lower.includes('note:')) {
    priority = 'important';
  }

  // Extract explicit Date/Due/Time line
  let dueOrEventAt = '';
  for (const line of lines) {
    const dueMatch = line.match(/^(?:due|deadline|date|when|time|schedule)\s*[:\-]\s*(.+)$/i);
    if (dueMatch) {
      dueOrEventAt = dueMatch[1].trim().slice(0, 40);
      break;
    }
  }
  if (!dueOrEventAt) {
    const inlineDate = cleaned.match(
      /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Today|Tomorrow|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,.-]+\d{0,2}[^\n,;]{0,22}/i,
    );
    if (inlineDate) {
      dueOrEventAt = inlineDate[0].trim().slice(0, 40);
    }
  }

  // Extract Venue
  let venue = '';
  for (const line of lines) {
    const venueMatch = line.match(/^(?:venue|location|room|hall|place)\s*[:\-]\s*(.+)$/i);
    if (venueMatch) {
      venue = venueMatch[1].trim().slice(0, 120);
      break;
    }
  }

  const rawTitle = (lines[0] || 'Class Update')
    .replace(/^\*+|\*+$/g, '')
    .replace(/^_+|_{1,}$/g, '')
    .slice(0, 140);

  const descriptionLines = lines.length > 1 ? lines.slice(1) : lines;
  const description = descriptionLines.join('\n').slice(0, 2000);

  return {
    category,
    title: rawTitle,
    description,
    priority,
    dueOrEventAt,
    venue,
    formUrl: isGoogleForm ? detectedUrl : '',
    requiresSubmission: category === 'task' || category === 'form' || category === 'event',
  };
}

export function buildWhatsAppShareUrl(
  post: Pick<ClassPost, 'title' | 'dueOrEventAt' | 'venue' | 'formUrl' | 'description' | 'requiresSubmission'>,
  pendingRows?: StudentReceiptRow[],
): string {
  const parts: string[] = [`*${post.title}*`];
  if (post.dueOrEventAt) parts.push(`Schedule: ${post.dueOrEventAt}`);
  if (post.venue) parts.push(`Venue: ${post.venue}`);
  if (post.formUrl) parts.push(`Form Link: ${post.formUrl}`);
  if (post.description) parts.push('', post.description);

  if (pendingRows && pendingRows.length > 0) {
    parts.push('', formatReminderMessage(post, pendingRows, true));
  }

  return `https://wa.me/?text=${encodeURIComponent(parts.join('\n'))}`;
}
