// Silme sonrası "geri al" satırı. Tabloda nerede silinirse silinsin ekranın altında görünür (position: sticky).
// Başka değişiklik yapılınca da durur: geri alma yalnız silinen öğeyi ve bağlarını döndürür. Yeni silme yerine geçer.
import { useDil } from '../i18n.js';

export function GeriAl({ metin, geriAl, kapat }) {
  const { t } = useDil();
  return (
    <div role="status" className="geri-al-kap">
      {metin && (
        <p className="ileti geri-al">
          <span>{metin}</span>
          {geriAl && (
            <button type="button" className="dugme metin" onClick={geriAl}>
              {t('geri_al')}
            </button>
          )}
          <button type="button" className="kapat" aria-label={t('kapat')} onClick={kapat}>
            ×
          </button>
        </p>
      )}
    </div>
  );
}
