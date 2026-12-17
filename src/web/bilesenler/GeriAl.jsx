// Silme sonrası "geri al" satırı. Silinen, kullanıcı başka bir değişiklik yapana kadar geri alınabilir.
import { useDil } from '../i18n.js';

export function GeriAl({ silinen }) {
  const { t } = useDil();
  return (
    <div role="status">
      {silinen && (
        <p className="ileti geri-al">
          {silinen.metin}{' '}
          <button type="button" className="dugme metin" onClick={silinen.geriAl}>
            {t('geri_al')}
          </button>
        </p>
      )}
    </div>
  );
}
