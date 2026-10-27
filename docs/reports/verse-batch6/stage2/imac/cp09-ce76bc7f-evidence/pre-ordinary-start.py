from flow import *
# End the inspected fixture task with a visible nested Back; leave no keyboard.
back_task();snap('fixture-final-safe-stop')
exec((E/'pre-ordinary.py').read_text())
