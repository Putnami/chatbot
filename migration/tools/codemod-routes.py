# Codemod: Next.js route handlers -> Putnami route.ts named exports via fetchHandler.
import re, sys
FN = re.compile(r'^export (async )?function (GET|POST|PUT|PATCH|DELETE)\((\w+)?(?:: (?:Request|NextRequest))?\) \{$')
for path in sys.argv[1:]:
    lines = open(path).read().split('\n')
    out, inside, changed = [], False, False
    for line in lines:
        m = FN.match(line)
        if m:
            param = m.group(3) or ''
            arg = f'{param}: Request' if param else ''
            out.append(f'export const {m.group(2)} = fetchHandler(async ({arg}) => {{')
            inside, changed = True, True
            continue
        if inside and line == '}':
            out.append('});'); inside = False; continue
        out.append(line)
    src = '\n'.join(out)
    if changed:
        src = src.replace('NextResponse.json(', 'Response.json(')
        src = re.sub(r'^import (type )?\{ ?(NextResponse|type NextRequest|NextRequest) ?\} from "next/server";\n', '', src, flags=re.M)
        src = src.replace('request.nextUrl', 'new URL(request.url)')
        src = src.replace('from "@/app/(auth)/auth"', 'from "@/lib/auth/server"')
        # the import goes after the last import statement
        imports = list(re.finditer(r'^import [\s\S]*?;\n', src, flags=re.M))
        pos = imports[-1].end() if imports else 0
        src = src[:pos] + 'import { fetchHandler } from "@/lib/http/fetch-handler";\n' + src[pos:]
        open(path, 'w').write(src)
        print('rewrote', path)
