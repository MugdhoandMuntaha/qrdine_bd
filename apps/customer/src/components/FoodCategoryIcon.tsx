'use client';

import React from 'react';
import {
  Beef,
  Cake,
  ChefHat,
  Coffee,
  CupSoda,
  Flame,
  Gamepad2,
  Grid3X3,
  Layers,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  Target,
  UtensilsCrossed,
} from 'lucide-react';

export function FoodCategoryIcon({
  name,
  className = 'h-6 w-6',
  strokeWidth = 1.9,
}: {
  name?: string | null;
  className?: string;
  strokeWidth?: number;
}) {
  const n = (name || '').toLowerCase();
  if (/burger|slider|whopper/.test(n)) return <Sandwich className={className} strokeWidth={strokeWidth} />;
  if (/pizza|flatbread|margherita/.test(n)) return <Pizza className={className} strokeWidth={strokeWidth} />;
  if (/sandwich|wrap|sub|roll|panini|shawarma/.test(n)) return <Sandwich className={className} strokeWidth={strokeWidth} />;
  if (/pasta|noodle|spaghetti|ramen|soup|chowmein/.test(n)) return <Soup className={className} strokeWidth={strokeWidth} />;
  if (/grill|kebab|bbq|steak|beef|tikka|tandoori/.test(n)) return <Beef className={className} strokeWidth={strokeWidth} />;
  if (/chicken|wing|tender|nugget|bucket|crispy|roast|broast/.test(n)) return <Flame className={className} strokeWidth={strokeWidth} />;
  if (/starter|salad|appetizer|side|fries|fry/.test(n)) return <Salad className={className} strokeWidth={strokeWidth} />;
  if (/coffee|latte|espresso|cappuccino|mocha|tea|chai|matcha/.test(n)) return <Coffee className={className} strokeWidth={strokeWidth} />;
  if (/drink|beverage|juice|shake|smoothie|mocktail|cola|soda|lassi|boba/.test(n)) return <CupSoda className={className} strokeWidth={strokeWidth} />;
  if (/dessert|cake|sweet|ice cream|pastry|bakery|donut/.test(n)) return <Cake className={className} strokeWidth={strokeWidth} />;
  if (/biryani|rice|polao|curry|main|signature|feast|kacchi|combo/.test(n)) return <ChefHat className={className} strokeWidth={strokeWidth} />;
  return <UtensilsCrossed className={className} strokeWidth={strokeWidth} />;
}

export function GameBadgeIcon({
  id,
  className = 'h-10 w-10',
  strokeWidth = 1.9,
}: {
  id: string;
  className?: string;
  strokeWidth?: number;
}) {
  const key = id.toLowerCase();
  if (key.includes('penalty') || key.includes('kick')) return <Target className={className} strokeWidth={strokeWidth} />;
  if (key.includes('burger') || key.includes('stack')) return <Layers className={className} strokeWidth={strokeWidth} />;
  if (key.includes('tic') || key.includes('toe')) return <Grid3X3 className={className} strokeWidth={strokeWidth} />;
  return <Gamepad2 className={className} strokeWidth={strokeWidth} />;
}
