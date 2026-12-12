import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App from '../src/App';
import i18n from '../src/i18n';

export async function renderHome(lang) {
  await i18n.changeLanguage(lang);
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '');
  return renderToString(
    <StaticRouter basename={basename || '/'} location={basename + '/' + lang}>
      <App />
    </StaticRouter>
  );
}
