import {WebLinksAddon} from "@xterm/addon-web-links";
import {openExternal} from "../open-external";

export class AppWebLinksAddon extends WebLinksAddon {
  constructor() {
    super((event, uri) => {
      event.preventDefault();
      void openExternal(uri);
    });
  }
}
