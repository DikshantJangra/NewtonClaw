/**
 * Sanitizes HTML tags for Telegram's strict parse_mode: 'HTML'
 * Supported tags: b, i, u, s, code, pre, a, blockquote
 */
export const sanitizeForTelegram = (text: string): string => {
  if (!text) return '';
  
  let formatted = text
    // 1. Pre-process Markdown to HTML mappings
    .replace(/\*\*(.*?)\*\*/g, '<b>$1</b>')
    .replace(/\*(.*?)\*/g, '<i>$1</i>')
    .replace(/`(.*?)`/g, '<code>$1</code>')
    .replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2">$1</a>')
    
    // 2. Clean up custom tags
    .replace(/<status>|<\/status>/gs, '')
    .replace(/<date>|<\/date>/gs, '')
    .replace(/<time>|<\/time>/gs, '')
    .replace(/<ul>|<\/ul>/gs, '')
    .replace(/<li>/gs, '• ')
    .replace(/<\/li>/gs, '\n')
    .replace(/<br\s*\/?>/gs, '\n')
    .replace(/<hr\s*\/?>/gs, '───────────────────\n')
    
    // 3. Final Strip: Remove any other tags not supported by Telegram
    .replace(/<(?!\/?(b|i|u|s|code|pre|a|blockquote)\b)[^>]+>/gs, '');

  return formatted.trim();
};
