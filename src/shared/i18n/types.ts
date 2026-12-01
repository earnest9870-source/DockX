import type { zhCN } from './zh-CN'

type WidenStringLiterals<T> = {
  [K in keyof T]: T[K] extends string ? string : WidenStringLiterals<T[K]>
}

export type I18nMessages = WidenStringLiterals<typeof zhCN>

type JoinPath<A extends string, B extends string> = `${A}.${B}`

type LeafKeys<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? Prefix extends ''
      ? K
      : JoinPath<Prefix, K>
    : LeafKeys<T[K], Prefix extends '' ? K : JoinPath<Prefix, K>>
}[keyof T & string]

export type MessageKey = LeafKeys<I18nMessages>
