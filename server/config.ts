
export const config = {
  // Use environment variable or default to development URL
  appUrl: process.env.APP_URL || (process.env.NODE_ENV === 'production' 
    ? process.env.REPL_URL || 'https://your-repl-name.replit.app'
    : 'http://localhost:5000'),
  
  // Client URL for CORS and redirects
  clientUrl: process.env.CLIENT_URL || (process.env.NODE_ENV === 'production'
    ? process.env.REPL_URL || 'https://your-repl-name.replit.app'
    : 'http://localhost:5000'),
  
  // API base URL
  apiUrl: process.env.API_URL || (process.env.NODE_ENV === 'production'
    ? (process.env.REPL_URL || 'https://your-repl-name.replit.app') + '/api'
    : 'http://localhost:5000/api'),
};
