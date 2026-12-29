'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CustomerTopBar } from '@/components/CustomerTopBar';
import { FoodTicTacToe3D } from '@/components/games/FoodTicTacToe3D';
import {
  readGameLaunchContext,
  type GameLaunchContext,
} from '@/components/games/gameCatalog';
import { useCustomerTheme } from '@/lib/theme';

export default function TicTacToe3DPage() {
  const theme = useCustomerTheme();
  const [ctx, setCtx] = useState<GameLaunchContext>({
    restaurantName: 'QR Dine Arcade',
    menuFoods: [],
    returnTo: null,
  });

  useEffect(() => {
    setCtx(readGameLaunchContext());
  }, []);

  return (
    <div className="ct-shell min-h-screen pb-14">
      <CustomerTopBar
        title="Food Tic-Tac-Toe 3D"
        backHref="/games"
        backLabel="Back to Game Arcade"
        theme={theme}
        rightSlot={
          ctx.returnTo ? (
            <Link
              href={ctx.returnTo}
              className="rounded-full bg-black/15 px-3 py-1.5 text-[11px] font-extrabold"
            >
              Order
            </Link>
          ) : undefined
        }
      />
      <main className="mx-auto max-w-[680px] px-4 pt-4 sm:px-5">
        <FoodTicTacToe3D
          theme={theme}
          restaurantName={ctx.restaurantName}
          menuFoods={ctx.menuFoods}
        />
      </main>
    </div>
  );
}
