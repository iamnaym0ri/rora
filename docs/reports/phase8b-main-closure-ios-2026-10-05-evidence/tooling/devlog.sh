#!/bin/zsh
# Rora-only device log capture (extension + system lines naming the app). Usage: devlog.sh start <tag> | stop | tail [n]
T=$HOME/.cache/rora-ios-tooling; mkdir -p $T/devlog; export PYTHONWARNINGS=ignore
case "$1" in
  start) [ -f $T/devlog/.pid ] && kill $(cat $T/devlog/.pid) 2>/dev/null
         f=$T/devlog/${2:-cap}-$(date -u +%Y%m%dT%H%M%SZ).log; ln -sf $f $T/devlog/current.log
         nohup $T/venv/bin/pymobiledevice3 syslog live -ei 'rorasocial|RoraNotificationService' > $f 2>/dev/null &
         echo $! > $T/devlog/.pid; echo "capturing -> $f";;
  stop)  [ -f $T/devlog/.pid ] && kill $(cat $T/devlog/.pid) 2>/dev/null; rm -f $T/devlog/.pid; echo "stopped $(readlink $T/devlog/current.log) ($(wc -l < $T/devlog/current.log) lines)";;
  tail)  tail -${2:-40} $T/devlog/current.log;;
esac
