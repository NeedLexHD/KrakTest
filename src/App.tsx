/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import Layout from './components/Layout';
import { StrategyProvider } from './lib/StrategyContext';
import { ThemeProvider } from './lib/ThemeContext';
import { DataEngineProvider } from './lib/dataEngine';

export default function App() {
  return (
    <ThemeProvider>
      <StrategyProvider>
        <DataEngineProvider>
          <Layout />
        </DataEngineProvider>
      </StrategyProvider>
    </ThemeProvider>
  );
}

