// The card shown under a coach reply when it found foods in an "I ate ..." message.
// It only displays and reports taps; nothing is saved until the parent handles onLog.
export default function CoachFoodCard({ proposal, mealCategories, onToggleItem, onMealChange, onLog }) {
  const { items, notFound, status, meal } = proposal;
  return (
    <div className="coach-food-card">
      {items.map((it, k) => (
        <div key={k} className={`coach-food-row${it.removed ? ' removed' : ''}`}>
          <div className="coach-food-info">
            <strong>{it.name}</strong>
            <span>{it.quantity !== 1 ? `${it.quantity} × ` : ''}{it.servingLabel} · {Math.round(it.calories)} kcal · {it.protein}g P · {it.carbs}g C · {it.fat}g F</span>
            {it.approximate && <span className="coach-food-warn">Closest match in the food database, not the exact item. Please check it.</span>}
            {it.portionGuessed && <span className="coach-food-warn">Portion size guessed, please check the amount.</span>}
          </div>
          {!status && (
            <button className="coach-food-x" aria-label={it.removed ? `Add back ${it.name}` : `Remove ${it.name}`}
              onClick={() => onToggleItem(k)}>{it.removed ? '+' : '×'}</button>
          )}
        </div>
      ))}
      {notFound.length > 0 && (
        <p className="coach-food-warn">Could not find {notFound.join(', ')} in the food databases, so I did not guess numbers. You can search for it in the Food tab.</p>
      )}
      {items.length > 0 && (status === 'done' ? (
        <p className="coach-food-done">Logged to your food log.</p>
      ) : (
        <div className="coach-food-actions">
          <select value={meal} aria-label="Meal" disabled={status === 'saving'}
            onChange={e => onMealChange(e.target.value)}>
            {mealCategories.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          <button className="coach-food-log"
            disabled={status === 'saving' || items.every(it => it.removed)}
            onClick={onLog}>
            {status === 'saving' ? 'Logging...' : status === 'error' ? 'Try again' : 'Log it'}
          </button>
          {status === 'error' && <span className="coach-food-warn">Some items did not save.</span>}
        </div>
      ))}
    </div>
  );
}
