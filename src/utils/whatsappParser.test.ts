import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWhatsAppShareUrl, parseWhatsAppMessage } from './whatsappParser';

test('parseWhatsAppMessage detects Google Form link, date, and title from forwarded chat', () => {
  const raw = `[08:12, 24/11/2026] Dr. Sharma: *Internship Survey Form - Mandatory*
Due: Fri, Nov 27 · 18:00
Please fill out your summer internship preference:
https://docs.google.com/forms/d/e/1FAIpQLSeDemo/viewform`;

  const parsed = parseWhatsAppMessage(raw);
  assert.equal(parsed.category, 'form');
  assert.equal(parsed.title, 'Internship Survey Form - Mandatory');
  assert.equal(parsed.dueOrEventAt, 'Fri, Nov 27 · 18:00');
  assert.equal(parsed.priority, 'urgent');
  assert.equal(
    parsed.formUrl,
    'https://docs.google.com/forms/d/e/1FAIpQLSeDemo/viewform',
  );
  assert.equal(parsed.requiresSubmission, true);
});

test('parseWhatsAppMessage detects event venue and category', () => {
  const raw = `*Annual Tech Symposium Registration*
Date: Sat, Dec 05 · 09:30
Venue: Main Auditorium Block C
Register with your 3-member team before Thursday.`;

  const parsed = parseWhatsAppMessage(raw);
  assert.equal(parsed.category, 'event');
  assert.equal(parsed.venue, 'Main Auditorium Block C');
  assert.equal(parsed.dueOrEventAt, 'Sat, Dec 05 · 09:30');
});

test('buildWhatsAppShareUrl encodes post text into wa.me link', () => {
  const url = buildWhatsAppShareUrl({
    title: 'OS Lab Record #4',
    dueOrEventAt: 'Thu, Nov 26',
    venue: '',
    formUrl: '',
    description: 'Upload signed PDF.',
    requiresSubmission: true,
  });
  assert.ok(url.startsWith('https://wa.me/?text='));
  assert.ok(decodeURIComponent(url).includes('OS Lab Record #4'));
});
