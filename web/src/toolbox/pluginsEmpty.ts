import type React from 'react';

// Standard Edition resolves @logos-toolbox-builtin to this empty registry
// so optional decoupled tool bundles are strictly omitted from the core build.
const emptyBuiltinPlugins: Record<string, React.ComponentType<any>> = {};

export default emptyBuiltinPlugins;
