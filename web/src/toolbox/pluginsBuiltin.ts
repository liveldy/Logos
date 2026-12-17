import type React from 'react';
import CalculatorPlugin from '../toolbox-plugins/calculator';
import PlannerPlugin from '../toolbox-plugins/planner';
import SchedulerPlugin from '../toolbox-plugins/scheduler';
import ResumePlugin from '../toolbox-plugins/resume';
import QuizPlugin from '../toolbox-plugins/quiz';
import MemoryPlugin from '../toolbox-plugins/memory';

// Offline Portable Edition statically packages local offline tools so no network download is needed.
const builtinPortablePlugins: Record<string, React.ComponentType<any>> = {
  calculator: CalculatorPlugin,
  planner: PlannerPlugin,
  scheduler: SchedulerPlugin,
  resume: ResumePlugin,
  quiz: QuizPlugin,
  memory: MemoryPlugin,
};

export default builtinPortablePlugins;
