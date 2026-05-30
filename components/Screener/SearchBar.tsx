'use client';

import { Input } from '@/components/ui/input';

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
}

export function SearchBar({ value, onChange }: SearchBarProps) {
  return (
    <Input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder="Search ETFs by name or ticker..."
      className="bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 w-full"
    />
  );
}
