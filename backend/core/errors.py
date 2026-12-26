class ApplicationError(Exception):
    """Expected failures shared by offline jobs and the HTTP interface."""


class NotFound(ApplicationError):
    pass


class InvalidScope(ApplicationError):
    pass


class Unavailable(ApplicationError):
    pass
