# After the free limit is back: new answers, saved read-only, scored, compared
cd "$(dirname "$0")/.."; (cd "$PWD/frozen/content" && sha256sum -c --quiet "$OLDPWD/new.sha256") || { echo "content changed since the freeze"; exit 1; }
sha256sum -c --quiet locked.sha256 base.sha256 || exit 1; date -u > new.when
# the locked runner, reading the frozen copy of the app instead of the working folder
sed "s#'/home/user/roshift-app/content'#path.join(E, 'frozen/content')#" run.js > run.frozen.js; grep -c frozen/content run.frozen.js
node run.frozen.js new new T5 T10 T6 T8 T3 T9 T2 T1 T4 T7; node score.js new | tee new.score.txt
find new -type f -not -path '*/luau/*' | sort | xargs -d '\n' sha256sum > newrun.sha256; chmod -R a-w new; node report/make.js base new
