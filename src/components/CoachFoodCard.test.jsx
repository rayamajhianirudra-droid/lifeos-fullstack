import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CoachFoodCard from './CoachFoodCard';

const meals = [
  { key: 'breakfast', label: 'Breakfast' }, { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' }, { key: 'snack', label: 'Snack' },
];
const item = (over = {}) => ({
  name: "Big Mac (McDonald's)", calories: 563, protein: 27.8, carbs: 44.9, fat: 30.7,
  servingLabel: '1 sandwich (219 g)', quantity: 1, grams: 219, removed: false, ...over,
});
const base = (over = {}) => ({ items: [item()], notFound: [], meal: 'lunch', status: null, ...over });
const setup = (proposal, handlers = {}) => render(
  <CoachFoodCard proposal={proposal} mealCategories={meals}
    onToggleItem={handlers.onToggleItem || vi.fn()} onMealChange={handlers.onMealChange || vi.fn()} onLog={handlers.onLog || vi.fn()} />);

describe('CoachFoodCard', () => {
  test('shows the found food with its numbers and a Log it button', () => {
    setup(base());
    expect(screen.getByText("Big Mac (McDonald's)")).toBeInTheDocument();
    expect(screen.getByText(/563 kcal/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log it' })).toBeEnabled();
  });

  test('Log it only reports the tap; the card saves nothing itself', () => {
    const onLog = vi.fn();
    setup(base(), { onLog });
    fireEvent.click(screen.getByRole('button', { name: 'Log it' }));
    expect(onLog).toHaveBeenCalledTimes(1);
  });

  test('removing every item disables Log it', () => {
    setup(base({ items: [item({ removed: true })] }));
    expect(screen.getByRole('button', { name: 'Log it' })).toBeDisabled();
  });

  test('items can be removed and meal changed', () => {
    const onToggleItem = vi.fn(); const onMealChange = vi.fn();
    setup(base(), { onToggleItem, onMealChange });
    fireEvent.click(screen.getByRole('button', { name: /Remove Big Mac/ }));
    expect(onToggleItem).toHaveBeenCalledWith(0);
    fireEvent.change(screen.getByLabelText('Meal'), { target: { value: 'dinner' } });
    expect(onMealChange).toHaveBeenCalledWith('dinner');
  });

  test('says plainly when a food was not found and shows no numbers for it', () => {
    setup(base({ items: [], notFound: ['Grandma stew'], status: 'none' }));
    expect(screen.getByText(/Could not find Grandma stew/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Log it' })).not.toBeInTheDocument();
  });

  test('warns when the match is only the closest one', () => {
    setup(base({ items: [item({ approximate: true })] }));
    expect(screen.getByText(/Closest match in the food database/)).toBeInTheDocument();
  });

  test('warns when the portion was guessed', () => {
    setup(base({ items: [item({ portionGuessed: true })] }));
    expect(screen.getByText(/Portion size guessed/)).toBeInTheDocument();
  });

  test('after saving it confirms and hides the buttons', () => {
    setup(base({ status: 'done' }));
    expect(screen.getByText('Logged to your food log.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Log it' })).not.toBeInTheDocument();
  });

  test('a failed save offers Try again', () => {
    setup(base({ status: 'error' }));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  });
});
