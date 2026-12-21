"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const rand = (v: number) => `R ${Math.round(v).toLocaleString("en-ZA")}`;

// Income per month: fees and subscriptions, stacked
const IncomeChart = ({ data }: { data: { month: string; fees: number; subscriptions: number }[] }) => (
  <ResponsiveContainer width="100%" height={300}>
    <BarChart data={data} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
      <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6b7280" }} tickLine={false} axisLine={false} />
      <YAxis tickFormatter={rand} tick={{ fontSize: 12, fill: "#6b7280" }} tickLine={false} axisLine={false} width={80} />
      <Tooltip formatter={(v) => rand(Number(v))} />
      <Legend />
      <Bar dataKey="fees" name="Fees" stackId="a" fill="#4f46e5" radius={[0, 0, 0, 0]} />
      <Bar dataKey="subscriptions" name="Subscriptions" stackId="a" fill="#22c55e" radius={[4, 4, 0, 0]} />
    </BarChart>
  </ResponsiveContainer>
);

export default IncomeChart;
