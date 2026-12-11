import type { AppType } from "@uikit/api/app";
import type { Hono } from "hono";
type A = AppType extends Hono<any, any, any> ? true : false;
const a: A = true;
console.log(a);
