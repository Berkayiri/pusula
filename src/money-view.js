// Finans ekranının ve özetlerin ortak hesapları: bir cüzdandan birikime ayrılan tutar ve "son hareketler" listesi.
// Hem ana süreçte hem ekranda yüklenir.
const moneyView = (() => {
  const rows = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
  // Bir cüzdanın birikim hareketleri: kendi hedeflerine ve ortak hedeflere eklediği ya da onlardan çektiği tutarlar.
  // Cüzdana özel hedefte hareket, başka bir cüzdan yazılmadıysa hedefin cüzdanına aittir.
  function movesOf(money, walletId) {
    const list = [];
    for (const wallet of rows(money?.wallets)) {
      for (const saving of rows(wallet.savings)) {
        for (const move of rows(saving.moves)) if ((move.walletId ?? wallet.id) === walletId) list.push({ move, saving, shared: false });
      }
    }
    for (const saving of rows(money?.shared)) {
      for (const move of rows(saving.moves)) if (move.walletId === walletId) list.push({ move, saving, shared: true });
    }
    return list;
  }
  // Bir tarih aralığında cüzdandan birikime ayrılan net tutar (eklenen eksi çekilen).
  function savedBetween(money, walletId, from, to) {
    const sum = movesOf(money, walletId).filter(({ move }) => move.date >= from && move.date <= to)
      .reduce((total, { move }) => total + (Number(move.amount) || 0), 0);
    return Math.round(sum * 100) / 100;
  }
  // Cüzdanın hareketleri, en yenisi başta: gelirler, giderler, birikime ayrılanlar ve birikimden çekilenler.
  // "to" verilirse o günden sonraki hareketler alınmaz. Saat (at) yalnızca kaydın girildiği anı bilen kayıtlarda vardır.
  function activity(money, walletId, to) {
    const wallet = rows(money?.wallets).find(item => item.id === walletId);
    if (!wallet) return [];
    const list = [];
    rows(wallet.entries).forEach((entry, order) => {
      if (to && entry.date > to) return;
      list.push({ kind: entry.type === 'income' ? 'income' : 'expense', date: entry.date, at: Number(entry.at) || 0, amount: entry.amount, entry, order });
    });
    movesOf(money, walletId).forEach(({ move, saving, shared }, order) => {
      if (!move.amount || (to && move.date > to)) return;
      list.push({ kind: move.amount > 0 ? 'saveIn' : 'saveOut', date: move.date, at: Number(move.at) || 0, amount: Math.abs(move.amount), saving, shared, order });
    });
    return list.sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at || b.order - a.order);
  }
  return { movesOf, savedBetween, activity };
})();
if (typeof module !== 'undefined') module.exports = moneyView;
