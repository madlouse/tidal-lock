// macOS host totals only. No process names, command lines, files or user input.
#include <mach/mach.h>
#include <time.h>
#include <sys/sysctl.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

static double ms(clockid_t c) {
  struct timespec tv;
  if (clock_gettime(c,&tv)) exit(2);
  return tv.tv_sec*1000.0+tv.tv_nsec*0.000001;
}
int main(int argc, char **argv) {
  if (argc!=3) return 1;
  const int iterations=atoi(argv[1]);
  const mach_port_t host=mach_host_self();
  printf("epoch_ms,monotonic_ms,pressure,pages_in,pages_out,decompress,compress,swap_in,swap_out,call_ms\n");
  for(int i=0;i<iterations && access(argv[2],F_OK)!=0;i++) {
    vm_statistics64_data_t vm={0};
    mach_msg_type_number_t n=HOST_VM_INFO64_COUNT;
    const double t=ms(CLOCK_MONOTONIC),wall=ms(CLOCK_REALTIME);
    if(host_statistics64(host,HOST_VM_INFO64,(host_info64_t)&vm,&n)!=KERN_SUCCESS) return 3;
    int pressure=0;
    size_t size=sizeof pressure;
    if(sysctlbyname("kern.memorystatus_vm_pressure_level",&pressure,&size,NULL,0)!=0)return 4;
    printf("%.3f,%.3f,%d,%llu,%llu,%llu,%llu,%llu,%llu,%.4f\n",wall,t,pressure,vm.pageins,vm.pageouts,vm.decompressions,vm.compressions,vm.swapins,vm.swapouts,ms(CLOCK_MONOTONIC)-t);
    if(i%16==0)fflush(stdout);
    usleep(250000);
  }
  return 0;
}
