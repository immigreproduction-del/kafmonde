#include <CoreGraphics/CoreGraphics.h>
#include <stdio.h>
#include <stdlib.h>

// Aucune capture d'écran. Seule la géométrie de la première fenêtre visible est utilisée.
int main(int argc, char **argv) {
  if (argc != 2) return 1;
  CFArrayRef list = CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements, kCGNullWindowID);
  if (!list) return 0;
  for (CFIndex i = 0; i < CFArrayGetCount(list); i++) {
    CFDictionaryRef win = CFArrayGetValueAtIndex(list, i);
    CFNumberRef layer = CFDictionaryGetValue(win, kCGWindowLayer);
    CFNumberRef owner = CFDictionaryGetValue(win, kCGWindowOwnerPID);
    CFDictionaryRef bounds = CFDictionaryGetValue(win, kCGWindowBounds);
    int level, pid;
    CGRect rect;
    if (!layer || !owner || !bounds || !CFNumberGetValue(layer, kCFNumberIntType, &level) || level != 0 ||
        !CFNumberGetValue(owner, kCFNumberIntType, &pid) || pid == atoi(argv[1]) ||
        !CGRectMakeWithDictionaryRepresentation(bounds, &rect) || rect.size.width < 120 || rect.size.height < 80) continue;
    printf("%.0f %.0f %.0f\n", CGRectGetMinX(rect), CGRectGetMinY(rect), CGRectGetMaxX(rect));
    break;
  }
  CFRelease(list);
  return 0;
}
