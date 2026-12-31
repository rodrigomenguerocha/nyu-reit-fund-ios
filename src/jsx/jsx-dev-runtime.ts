import * as R from 'react/jsx-dev-runtime'
import { withTerms } from './terms.ts'

export type { JSX } from 'react/jsx-runtime'
export const Fragment = R.Fragment
export const jsxDEV: typeof R.jsxDEV = (type, props, ...rest) => R.jsxDEV(type, withTerms(type, props), ...rest)
