import Swal, { SweetAlertIcon, SweetAlertOptions } from "sweetalert2";

export type NotifyOptions = SweetAlertOptions;

function fire(textOrOptions: string | NotifyOptions, icon?: SweetAlertIcon, options?: NotifyOptions) {
  if (typeof textOrOptions === "string") {
    return Swal.fire({
      text: textOrOptions,
      icon,
      ...options,
    });
  }
  // direct options pass-through
  return Swal.fire(textOrOptions);
}

function success(text: string, options?: NotifyOptions) {
  return fire(text, "success", {
    timer: 1500,
    showConfirmButton: false,
    ...options,
  });
}

function error(text: string, options?: NotifyOptions) {
  return fire(text, "error", {
    showConfirmButton: true,
    ...options,
  });
}

function info(text: string, options?: NotifyOptions) {
  return fire(text, "info", {
    timer: 1200,
    showConfirmButton: false,
    ...options,
  });
}

function warn(text: string, options?: NotifyOptions,timer?:number,showConfirmButton?:boolean) {
  return fire(text, "warning", {
    showConfirmButton: showConfirmButton || false,
    timer: showConfirmButton ? undefined : timer || 1500,
    ...options,
  });
}

const notify = { success, error, info, warn, fire };
export default notify;
