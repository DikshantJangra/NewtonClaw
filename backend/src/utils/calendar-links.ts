/**
 * Generates a Google Calendar "Deep Link" for manual saving.
 * No Auth required.
 */
export const generateGoogleDeepLink = (event: {
  title: string,
  start: string, // ISO Format
  end: string,   // ISO Format
  description: string
}) => {
  const baseUrl = "https://calendar.google.com/calendar/render?action=TEMPLATE";
  
  // Format dates for Google: YYYYMMDDTHHmmSSZ
  const format = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toISOString().replace(/-|:|\.\d\d\d/g, "");
  };
  
  const params = new URLSearchParams({
    text: `🎓 ${event.title}`,
    dates: `${format(event.start)}/${format(event.end)}`,
    details: event.description,
    sf: "true",
    output: "xml"
  });

  return `${baseUrl}&${params.toString()}`;
};
