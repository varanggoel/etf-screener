'use client';

import { useEffect, useRef } from 'react';

interface TradingViewWidgetProps {
  ticker: string;
  theme?: 'light' | 'dark';
}

const TV_SCRIPT_ID = 'tradingview-widget-script';

export function TradingViewWidget({ ticker, theme = 'dark' }: TradingViewWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = '';

    function createWidget() {
      if (!containerRef.current) return;
      new (window as any).TradingView.widget({
        container_id: `tv_${ticker}`,
        symbol: `NSE:${ticker}`,
        interval: 'D',
        timezone: 'Asia/Kolkata',
        theme,
        style: '1',
        locale: 'in',
        toolbar_bg: '#0f1117',
        enable_publishing: false,
        hide_top_toolbar: false,
        hide_legend: false,
        save_image: false,
        allow_symbol_change: false,
        autosize: true,
        studies: [],
        show_popup_button: false,
      });
    }

    if ((window as any).TradingView) {
      createWidget();
      return () => { if (containerRef.current) containerRef.current.innerHTML = ''; };
    }

    let script = document.getElementById(TV_SCRIPT_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = TV_SCRIPT_ID;
      script.src = 'https://s3.tradingview.com/tv.js';
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', createWidget);

    const container = containerRef.current;
    return () => {
      document.getElementById(TV_SCRIPT_ID)?.removeEventListener('load', createWidget);
      if (container) container.innerHTML = '';
    };
  }, [ticker, theme]);

  return (
    <div>
      <div id={`tv_${ticker}`} ref={containerRef} className="w-full h-[500px] rounded-lg overflow-hidden" />
      <p className="text-xs text-gray-500 mt-1">
        Chart data powered by{' '}
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="underline">
          TradingView
        </a>
      </p>
    </div>
  );
}
