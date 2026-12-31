import * as R from 'react/jsx-runtime'
import { withTerms } from './terms.ts'

export type { JSX } from 'react/jsx-runtime'
export const Fragment = R.Fragment
export const jsx: typeof R.jsx = (type, props, key) => R.jsx(type, withTerms(type, props), key)
export const jsxs: typeof R.jsxs = (type, props, key) => R.jsxs(type, withTerms(type, props), key)
